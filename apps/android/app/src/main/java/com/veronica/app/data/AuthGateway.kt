package com.veronica.app.data

import android.content.Context
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.auth.userProfileChangeRequest
import com.veronica.app.FirebaseBootstrap
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.tasks.await
import java.util.UUID

/** Shared identity. Same Firebase account as the web client when configured. */
interface AuthGateway {
    val kind: String
    val currentUid: String?
    val displayName: String
    val email: String?
    fun observeUid(): Flow<String?>
    suspend fun signIn(email: String, password: String)
    suspend fun signUp(email: String, password: String, name: String)
    suspend fun signOut()
}

class FirebaseAuthGateway : AuthGateway {
    override val kind = "firebase"
    private val auth: FirebaseAuth get() = Firebase.auth

    override val currentUid: String? get() = auth.currentUser?.uid
    override val displayName: String
        get() = auth.currentUser?.displayName ?: auth.currentUser?.email?.substringBefore("@") ?: "You"
    override val email: String? get() = auth.currentUser?.email

    override fun observeUid(): Flow<String?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser?.uid) }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }.distinctUntilChanged()

    override suspend fun signIn(email: String, password: String) {
        auth.signInWithEmailAndPassword(email, password).await()
    }

    override suspend fun signUp(email: String, password: String, name: String) {
        val result = auth.createUserWithEmailAndPassword(email, password).await()
        result.user?.let { user ->
            if (name.isNotBlank()) {
                user.updateProfile(userProfileChangeRequest { displayName = name }).await()
            }
        }
    }

    override suspend fun signOut() {
        auth.signOut()
    }
}

/**
 * Local identity for demo mode. Not security: it is a stable local uid so the
 * product can be used before a Firebase project exists.
 */
class DemoAuthGateway(context: Context) : AuthGateway {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    override val kind = "demo"
    override val currentUid: String? get() = prefs.getString(KEY_UID, null)
    override val displayName: String get() = prefs.getString(KEY_NAME, null) ?: "You"
    override val email: String? get() = prefs.getString(KEY_EMAIL, null)

    override fun observeUid(): Flow<String?> = callbackFlow {
        trySend(currentUid)
        val listener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
            if (key == KEY_UID) trySend(currentUid)
        }
        prefs.registerOnSharedPreferenceChangeListener(listener)
        awaitClose { prefs.unregisterOnSharedPreferenceChangeListener(listener) }
    }.distinctUntilChanged()

    override suspend fun signIn(email: String, password: String) {
        if (!email.contains("@")) throw IllegalArgumentException("Enter an email address.")
        if (password.length < 4) throw IllegalArgumentException("Demo password needs 4+ characters.")
        store(email, email.substringBefore("@"))
    }

    override suspend fun signUp(email: String, password: String, name: String) {
        if (password.length < 6) throw IllegalArgumentException("Use at least 6 characters.")
        store(email, name.ifBlank { email.substringBefore("@") })
    }

    override suspend fun signOut() {
        prefs.edit().remove(KEY_UID).apply()
    }

    private fun store(email: String, name: String) {
        val uid = "demo_" + email.lowercase().replace(Regex("[^a-z0-9]"), "_")
        prefs.edit().putString(KEY_UID, uid).putString(KEY_EMAIL, email).putString(KEY_NAME, name).apply()
    }

    companion object {
        private const val PREFS = "veronica_demo_auth"
        private const val KEY_UID = "uid"
        private const val KEY_EMAIL = "email"
        private const val KEY_NAME = "name"

        /** Create the local identity without going through the sign-in form. */
        fun enter(context: Context, email: String = "demo@veronica.local", name: String = "Demo") {
            val uid = "demo_" + email.lowercase().replace(Regex("[^a-z0-9]"), "_")
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_UID, uid)
                .putString(KEY_EMAIL, email)
                .putString(KEY_NAME, name)
                .commit()
        }
    }
}

/**
 * Service graph. One instance per process; Compose screens get everything through
 * the ViewModel so there are no hidden globals in the UI layer.
 */
data class Services(
    val repository: VeronicaRepository,
    val auth: AuthGateway,
    val cloudModel: String,
)

object ServicesFactory {
    @Volatile
    private var cached: Services? = null

    /** Drop the cached graph so a restart can pick up a different mode. */
    fun reset() {
        synchronized(this) { cached = null }
    }

    fun get(context: Context): Services {
        cached?.let { return it }
        synchronized(this) {
            cached?.let { return it }
            val configured = FirebaseBootstrap.active(context)
            val repository: VeronicaRepository =
                if (configured) FirestoreRepository() else LocalRepository(context.applicationContext)
            val auth: AuthGateway =
                if (configured) FirebaseAuthGateway() else DemoAuthGateway(context.applicationContext)
            val model = if (configured) FirebaseBootstrap.cloudModel() else "gemini-2.5-flash"
            return Services(repository, auth, model).also { cached = it }
        }
    }

    /** Exposed for tests and for a future "switch account" flow. */
    fun newDeviceUid(): String = "dev_${UUID.randomUUID()}"
}

package com.veronica.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.firebase.Firebase
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.firestore
import com.veronica.app.domain.AiPreferences
import com.veronica.app.domain.ChatMessage
import com.veronica.app.domain.Conversation
import com.veronica.app.domain.DeviceRecord
import com.veronica.app.domain.MemoryRecord
import com.veronica.app.domain.PrivacySettings
import com.veronica.app.domain.VeronicaTask
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.json.Json
/**
 * Persistence seam.
 *
 * Firestore when the project is configured (shared with the web client), otherwise a
 * local DataStore so the app is usable offline and before a project exists.
 */
interface VeronicaRepository {
    val kind: String

    fun conversations(uid: String): Flow<List<Conversation>>
    suspend fun saveConversation(conversation: Conversation)

    fun messages(uid: String, conversationId: String): Flow<List<ChatMessage>>
    suspend fun saveMessage(message: ChatMessage)

    fun tasks(uid: String): Flow<List<VeronicaTask>>
    suspend fun saveTask(task: VeronicaTask)
    suspend fun deleteTask(uid: String, id: String)

    fun memories(uid: String): Flow<List<MemoryRecord>>
    suspend fun saveMemory(memory: MemoryRecord)
    suspend fun deleteMemory(uid: String, id: String)

    fun devices(uid: String): Flow<List<DeviceRecord>>
    suspend fun saveDevice(device: DeviceRecord)
    suspend fun touchDevice(uid: String, id: String, at: Long)

    suspend fun loadPreferences(uid: String): AiPreferences?
    suspend fun savePreferences(uid: String, prefs: AiPreferences)
    suspend fun loadPrivacy(uid: String): PrivacySettings?
    suspend fun savePrivacy(uid: String, privacy: PrivacySettings)
}

private fun userPath(uid: String) = "users/$uid"

class FirestoreRepository : VeronicaRepository {
    override val kind = "firestore"
    private val db: FirebaseFirestore get() = Firebase.firestore

    private fun <T> watch(path: String, parse: (Map<String, Any?>) -> T?, sort: (List<T>) -> List<T>): Flow<List<T>> =
        callbackFlow {
            val registration: ListenerRegistration = db.collection(path)
                .addSnapshotListener { snapshot, error ->
                    if (error != null) {
                        trySend(emptyList())
                        return@addSnapshotListener
                    }
                    val rows = snapshot?.documents?.mapNotNull { parse(it.data ?: emptyMap()) } ?: emptyList()
                    trySend(sort(rows))
                }
            awaitClose { registration.remove() }
        }.distinctUntilChanged()

    override fun conversations(uid: String): Flow<List<Conversation>> =
        watch("${userPath(uid)}/conversations", ::conversationFromMap) { rows ->
            rows.sortedWith(compareByDescending<Conversation> { it.pinned }.thenByDescending { it.updatedAt })
        }

    override suspend fun saveConversation(conversation: Conversation) {
        db.document("${userPath(conversation.uid)}/conversations/${conversation.id}")
            .set(conversation.toMap())
    }

    override fun messages(uid: String, conversationId: String): Flow<List<ChatMessage>> =
        watch("${userPath(uid)}/conversations/$conversationId/messages", ::messageFromMap) { rows ->
            rows.sortedBy { it.createdAt }
        }

    override suspend fun saveMessage(message: ChatMessage) {
        db.document("${userPath(message.uid)}/conversations/${message.conversationId}/messages/${message.id}")
            .set(message.toMap())
    }

    override fun tasks(uid: String): Flow<List<VeronicaTask>> =
        watch("${userPath(uid)}/tasks", ::taskFromMap) { rows -> rows.sortedByDescending { it.updatedAt } }

    override suspend fun saveTask(task: VeronicaTask) {
        db.document("${userPath(task.uid)}/tasks/${task.id}").set(task.toMap())
    }

    override suspend fun deleteTask(uid: String, id: String) {
        db.document("${userPath(uid)}/tasks/$id").delete()
    }

    override fun memories(uid: String): Flow<List<MemoryRecord>> =
        watch("${userPath(uid)}/memories", ::memoryFromMap) { rows ->
            rows.sortedWith(compareByDescending<MemoryRecord> { it.pinned }.thenByDescending { it.updatedAt })
        }

    override suspend fun saveMemory(memory: MemoryRecord) {
        db.document("${userPath(memory.uid)}/memories/${memory.id}").set(memory.toMap())
    }

    override suspend fun deleteMemory(uid: String, id: String) {
        db.document("${userPath(uid)}/memories/$id").delete()
    }

    override fun devices(uid: String): Flow<List<DeviceRecord>> =
        watch("${userPath(uid)}/devices", ::deviceFromMap) { rows -> rows.sortedByDescending { it.lastActiveAt } }

    override suspend fun saveDevice(device: DeviceRecord) {
        db.document("${userPath(device.uid)}/devices/${device.id}").set(device.toMap())
    }

    override suspend fun touchDevice(uid: String, id: String, at: Long) {
        db.document("${userPath(uid)}/devices/$id").update("lastActiveAt", at)
    }

    override suspend fun loadPreferences(uid: String): AiPreferences? = runCatching {
        val snap = db.document("${userPath(uid)}/settings/ai_preferences").get().await()
        val map = snap.data ?: return@runCatching null
        AiPreferences(
            defaultMode = com.veronica.app.domain.InferenceMode.valueOf(
                (map["defaultMode"] as? String) ?: "PREFER_ON_DEVICE",
            ),
            cloudModel = map["cloudModel"] as? String ?: "gemini-2.5-flash",
            cloudFallbackAllowed = map["cloudFallbackAllowed"] as? Boolean ?: true,
            showInferenceSource = map["showInferenceSource"] as? Boolean ?: true,
            streamingEnabled = map["streamingEnabled"] as? Boolean ?: true,
        )
    }.getOrNull()

    override suspend fun savePreferences(uid: String, prefs: AiPreferences) {
        db.document("${userPath(uid)}/settings/ai_preferences").set(
            mapOf(
                "defaultMode" to prefs.defaultMode.name,
                "cloudModel" to prefs.cloudModel,
                "cloudFallbackAllowed" to prefs.cloudFallbackAllowed,
                "showInferenceSource" to prefs.showInferenceSource,
                "streamingEnabled" to prefs.streamingEnabled,
            ),
        )
    }

    override suspend fun loadPrivacy(uid: String): PrivacySettings? = runCatching {
        val snap = db.document("${userPath(uid)}/settings/privacy").get().await()
        val map = snap.data ?: return@runCatching null
        PrivacySettings(
            localOnlyMode = map["localOnlyMode"] as? Boolean ?: false,
            requireMemoryApproval = map["requireMemoryApproval"] as? Boolean ?: true,
            requireNetworkApproval = map["requireNetworkApproval"] as? Boolean ?: false,
            retentionDays = (map["retentionDays"] as? Number)?.toInt() ?: 0,
        )
    }.getOrNull()

    override suspend fun savePrivacy(uid: String, privacy: PrivacySettings) {
        db.document("${userPath(uid)}/settings/privacy").set(
            mapOf(
                "localOnlyMode" to privacy.localOnlyMode,
                "requireMemoryApproval" to privacy.requireMemoryApproval,
                "requireNetworkApproval" to privacy.requireNetworkApproval,
                "retentionDays" to privacy.retentionDays,
            ),
        )
    }
}

private val Context.localStore: DataStore<Preferences> by preferencesDataStore("veronica_local_v1")

/**
 * Local demo store.
 *
 * Documents are kept as JSON blobs per collection. Deliberately simple: this exists so
 * the product is fully usable without a Firebase project, not to be a database.
 */
class LocalRepository(private val context: Context) : VeronicaRepository {
    override val kind = "local"

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        prettyPrint = false
    }

    private fun <T> collection(
        uid: String,
        name: String,
        decode: (String) -> List<T>,
        sort: (List<T>) -> List<T>,
    ): Flow<List<T>> {
        val key = stringPreferencesKey("${name}_$uid")
        return context.localStore.data
            .map { it[key] ?: "[]" }
            .map { decode(it) }
            .map(sort)
            .distinctUntilChanged()
    }

    override fun conversations(uid: String): Flow<List<Conversation>> = collection(
        uid, "conversations",
        decode = { raw -> runCatching { json.decodeFromString<List<Conversation>>(raw) }.getOrDefault(emptyList()) },
        sort = { rows -> rows.sortedWith(compareByDescending<Conversation> { it.pinned }.thenByDescending { it.updatedAt }) },
    )

    override suspend fun saveConversation(conversation: Conversation) = upsert(
        conversation.uid, "conversations", conversation.id,
        decode = { raw -> runCatching { json.decodeFromString<List<Conversation>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        row = conversation,
        idOf = { it.id },
    )

    override fun messages(uid: String, conversationId: String): Flow<List<ChatMessage>> = collection(
        uid, "messages_$conversationId",
        decode = { raw -> runCatching { json.decodeFromString<List<ChatMessage>>(raw) }.getOrDefault(emptyList()) },
        sort = { rows -> rows.sortedBy { it.createdAt } },
    )

    override suspend fun saveMessage(message: ChatMessage) = upsert(
        message.uid, "messages_${message.conversationId}", message.id,
        decode = { raw -> runCatching { json.decodeFromString<List<ChatMessage>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        row = message,
        idOf = { it.id },
    )

    override fun tasks(uid: String): Flow<List<VeronicaTask>> = collection(
        uid, "tasks",
        decode = { raw -> runCatching { json.decodeFromString<List<VeronicaTask>>(raw) }.getOrDefault(emptyList()) },
        sort = { rows -> rows.sortedByDescending { it.updatedAt } },
    )

    override suspend fun saveTask(task: VeronicaTask) = upsert(
        task.uid, "tasks", task.id,
        decode = { raw -> runCatching { json.decodeFromString<List<VeronicaTask>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        row = task,
        idOf = { it.id },
    )

    override suspend fun deleteTask(uid: String, id: String) = remove(
        uid, "tasks", id,
        decode = { raw -> runCatching { json.decodeFromString<List<VeronicaTask>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        idOf = { it.id },
    )

    override fun memories(uid: String): Flow<List<MemoryRecord>> = collection(
        uid, "memories",
        decode = { raw -> runCatching { json.decodeFromString<List<MemoryRecord>>(raw) }.getOrDefault(emptyList()) },
        sort = { rows -> rows.sortedWith(compareByDescending<MemoryRecord> { it.pinned }.thenByDescending { it.updatedAt }) },
    )

    override suspend fun saveMemory(memory: MemoryRecord) = upsert(
        memory.uid, "memories", memory.id,
        decode = { raw -> runCatching { json.decodeFromString<List<MemoryRecord>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        row = memory,
        idOf = { it.id },
    )

    override suspend fun deleteMemory(uid: String, id: String) = remove(
        uid, "memories", id,
        decode = { raw -> runCatching { json.decodeFromString<List<MemoryRecord>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        idOf = { it.id },
    )

    override fun devices(uid: String): Flow<List<DeviceRecord>> = collection(
        uid, "devices",
        decode = { raw -> runCatching { json.decodeFromString<List<DeviceRecord>>(raw) }.getOrDefault(emptyList()) },
        sort = { rows -> rows.sortedByDescending { it.lastActiveAt } },
    )

    override suspend fun saveDevice(device: DeviceRecord) = upsert(
        device.uid, "devices", device.id,
        decode = { raw -> runCatching { json.decodeFromString<List<DeviceRecord>>(raw) }.getOrDefault(emptyList()) },
        encode = { rows -> json.encodeToString(rows) },
        row = device,
        idOf = { it.id },
    )

    override suspend fun touchDevice(uid: String, id: String, at: Long) {
        val key = stringPreferencesKey("devices_$uid")
        context.localStore.edit { prefs ->
            val rows = runCatching { json.decodeFromString<List<DeviceRecord>>(prefs[key] ?: "[]") }
                .getOrDefault(emptyList())
                .map { if (it.id == id) it.copy(lastActiveAt = at) else it }
            prefs[key] = json.encodeToString(rows)
        }
    }

    override suspend fun loadPreferences(uid: String): AiPreferences? = runCatching {
        val key = stringPreferencesKey("prefs_$uid")
        val raw = context.localStore.data.first()[key] ?: return@runCatching null
        json.decodeFromString<AiPreferences>(raw)
    }.getOrNull()

    override suspend fun savePreferences(uid: String, prefs: AiPreferences) {
        context.localStore.edit { it[stringPreferencesKey("prefs_$uid")] = json.encodeToString(prefs) }
    }

    override suspend fun loadPrivacy(uid: String): PrivacySettings? = runCatching {
        val key = stringPreferencesKey("privacy_$uid")
        val raw = context.localStore.data.first()[key] ?: return@runCatching null
        json.decodeFromString<PrivacySettings>(raw)
    }.getOrNull()

    override suspend fun savePrivacy(uid: String, privacy: PrivacySettings) {
        context.localStore.edit { it[stringPreferencesKey("privacy_$uid")] = json.encodeToString(privacy) }
    }

    private suspend fun <T> upsert(
        uid: String,
        name: String,
        id: String,
        decode: (String) -> List<T>,
        encode: (List<T>) -> String,
        row: T,
        idOf: (T) -> String,
    ) {
        val key = stringPreferencesKey("${name}_$uid")
        context.localStore.edit { prefs ->
            val rows = decode(prefs[key] ?: "[]").toMutableList()
            val index = rows.indexOfFirst { idOf(it) == id }
            if (index >= 0) rows[index] = row else rows.add(row)
            prefs[key] = encode(rows)
        }
    }

    private suspend fun <T> remove(
        uid: String,
        name: String,
        id: String,
        decode: (String) -> List<T>,
        encode: (List<T>) -> String,
        idOf: (T) -> String,
    ) {
        val key = stringPreferencesKey("${name}_$uid")
        context.localStore.edit { prefs ->
            val rows = decode(prefs[key] ?: "[]").filterNot { idOf(it) == id }
            prefs[key] = encode(rows)
        }
    }
}

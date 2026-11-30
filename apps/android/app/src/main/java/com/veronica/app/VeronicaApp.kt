package com.veronica.app

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.remoteConfigSettings
import java.util.UUID

/**
 * Firebase bootstrap.
 *
 * Two supported setups:
 *  1. google-services.json in app/ — the plugin generates the resources.
 *  2. Values in local.properties (FIREBASE_API_KEY, ...) — we build FirebaseOptions
 *     at runtime. This is what lets the repo build and run before a project exists.
 *
 * With neither, the app runs in demo mode: local storage + simulated inference.
 */
object FirebaseBootstrap {
    private const val TAG = "VeronicaFirebase"

    private const val PREFS = "veronica_prefs"
    private const val FORCE_DEMO = "force_demo"

    @Volatile
    var configured: Boolean = false
        private set

    /**
     * A device can fall back to the local graph from the sign-in screen. That keeps
     * the app usable when the Firebase project has no auth provider enabled yet,
     * instead of leaving it stuck on a form that cannot succeed.
     */
    fun forcedDemo(context: Context): Boolean =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(FORCE_DEMO, false)

    fun requestDemo(context: Context) {
        // commit(), not apply(): the process is restarted immediately afterwards and an
        // asynchronous write would be lost.
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(FORCE_DEMO, true).commit()
    }

    /** True when the Firebase service graph should be used at all. */
    fun active(context: Context): Boolean = configured && !forcedDemo(context)

    @Volatile
    var appCheckInstalled: Boolean = false
        private set

    fun initialize(context: Context) {
        if (BuildConfig.FIREBASE_API_KEY.isBlank() || BuildConfig.FIREBASE_APPLICATION_ID.isBlank()) {
            Log.i(TAG, "No Firebase credentials — running in demo mode.")
            configured = false
            return
        }

        runCatching {
            if (FirebaseApp.getApps(context).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setApplicationId(BuildConfig.FIREBASE_APPLICATION_ID)
                    .setApiKey(BuildConfig.FIREBASE_API_KEY)
                    .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                    .apply {
                        if (BuildConfig.FIREBASE_GCM_SENDER_ID.isNotBlank()) {
                            setGcmSenderId(BuildConfig.FIREBASE_GCM_SENDER_ID)
                        }
                        if (BuildConfig.FIREBASE_STORAGE_BUCKET.isNotBlank()) {
                            setStorageBucket(BuildConfig.FIREBASE_STORAGE_BUCKET)
                        }
                    }
                    .build()
                FirebaseApp.initializeApp(context, options)
            }
            configured = true
            installAppCheck()
            warmUpRemoteConfig()
        }.onFailure { err ->
            Log.e(TAG, "Firebase initialisation failed; demo mode only.", err)
            configured = false
        }
    }

    private fun installAppCheck() {
        runCatching {
            val factory = if (BuildConfig.DEBUG) {
                // Register the printed debug token in the Firebase console to use this.
                DebugAppCheckProviderFactory.getInstance()
            } else {
                PlayIntegrityAppCheckProviderFactory.getInstance()
            }
            FirebaseAppCheck.getInstance().installAppCheckProviderFactory(factory)
            appCheckInstalled = true
        }.onFailure { Log.e(TAG, "App Check install failed", it) }
    }

    private fun warmUpRemoteConfig() {
        runCatching {
            val remote = FirebaseRemoteConfig.getInstance()
            remote.setConfigSettingsAsync(
                remoteConfigSettings {
                    minimumFetchIntervalInSeconds = if (BuildConfig.DEBUG) 0 else 3600
                },
            )
            remote.setDefaultsAsync(mapOf("cloud_model" to BuildConfig.CLOUD_MODEL))
            remote.fetchAndActivate()
        }.onFailure { Log.w(TAG, "Remote Config unavailable", it) }
    }

    /** Cloud model can be changed from the console without shipping a build. */
    fun cloudModel(): String = runCatching {
        FirebaseRemoteConfig.getInstance().getString("cloud_model")
    }.getOrNull()?.takeIf { it.isNotBlank() } ?: BuildConfig.CLOUD_MODEL
}

/** Stable per-install device identity. Not a tracking ID: local to this install. */
object DeviceIdentity {
    private const val PREFS = "veronica.identity"
    private const val KEY = "device_id"

    fun id(context: Context): String {
        val prefs: SharedPreferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString(KEY, null)?.let { return it }
        val fresh = "dev_${UUID.randomUUID()}"
        prefs.edit().putString(KEY, fresh).apply()
        return fresh
    }

    fun environment(): String {
        val model = listOf(Build.MANUFACTURER, Build.MODEL)
            .filter { it.isNotBlank() }
            .joinToString(" ")
            .replaceFirstChar { it.uppercase() }
        return "$model / Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})"
    }

    fun friendlyName(): String {
        val model = Build.MODEL?.takeIf { it.isNotBlank() } ?: "Android device"
        return model.replaceFirstChar { it.uppercase() }
    }
}

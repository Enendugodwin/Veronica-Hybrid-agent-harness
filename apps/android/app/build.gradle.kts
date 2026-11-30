import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

/**
 * Firebase configuration without committing google-services.json.
 *
 * Values are read from local.properties (gitignored) or -P properties. If a real
 * google-services.json is dropped into app/, the google-services plugin is applied
 * instead and those values win. With neither present the app runs in demo mode.
 */
val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

fun firebaseValue(key: String): String =
    (localProperties.getProperty(key) ?: project.findProperty(key)?.toString() ?: "").trim()

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.veronica.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.veronica.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"

        buildConfigField("String", "FIREBASE_API_KEY", "\"${firebaseValue("FIREBASE_API_KEY")}\"")
        buildConfigField("String", "FIREBASE_APPLICATION_ID", "\"${firebaseValue("FIREBASE_APPLICATION_ID")}\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${firebaseValue("FIREBASE_PROJECT_ID")}\"")
        buildConfigField("String", "FIREBASE_GCM_SENDER_ID", "\"${firebaseValue("FIREBASE_GCM_SENDER_ID")}\"")
        buildConfigField("String", "FIREBASE_STORAGE_BUCKET", "\"${firebaseValue("FIREBASE_STORAGE_BUCKET")}\"")
        buildConfigField("String", "CLOUD_MODEL", "\"${firebaseValue("CLOUD_MODEL").ifBlank { "gemini-2.5-flash" }}\"")
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            // Debug builds carry package `com.veronica.app.debug`, which has its own
            // Firebase app registration (App Check / Play Integrity are per-package).
            buildConfigField(
                "String",
                "FIREBASE_APPLICATION_ID",
                "\"${firebaseValue("FIREBASE_APPLICATION_ID_DEBUG").ifBlank { firebaseValue("FIREBASE_APPLICATION_ID") }}\"",
            )
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.12.01")
    implementation(composeBom)

    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.4")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.4")
    implementation("androidx.navigation:navigation-compose:2.9.8")

    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    debugImplementation("androidx.compose.ui:ui-tooling")

    implementation("androidx.datastore:datastore-preferences:1.1.7")

    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-ai")
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-config")
    implementation("com.google.firebase:firebase-appcheck-playintegrity")
    // The debug provider is referenced from shared code and selected at runtime by
    // BuildConfig.DEBUG, so it must compile into every variant.
    implementation("com.google.firebase:firebase-appcheck-debug")

    // On-device Gemini Nano prompt API (experimental; availability is probed at runtime).
    implementation("com.google.mlkit:genai-prompt:1.0.0-beta5")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.11.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")

    testImplementation("junit:junit:4.13.2")
}

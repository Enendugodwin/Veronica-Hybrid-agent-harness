package com.veronica.app.inference

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.FirebaseAI
import com.google.firebase.ai.InferenceMode as FirebaseInferenceMode
import com.google.firebase.ai.InferenceSource as FirebaseInferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.veronica.app.FirebaseBootstrap
import com.veronica.app.domain.InferenceSource
import kotlinx.coroutines.flow.toList

/**
 * Firebase AI Logic hybrid backend (Android).
 *
 * Verified against firebase-ai 18.2.0:
 *   Firebase.ai(backend = GenerativeBackend.googleAI())
 *   .generativeModel(modelName, onDeviceConfig = OnDeviceConfig(InferenceMode.X))
 *   .onDeviceExtension.checkStatus()  -> UNAVAILABLE | DOWNLOADABLE | DOWNLOADING | AVAILABLE
 *   response.inferenceSource          -> ON_DEVICE | IN_CLOUD
 *
 * On-device limits we respect: single turn, text (+ one image), structured output.
 * Multi-turn, PDF, audio and tool calling go to the cloud by policy, not by accident.
 */
@OptIn(PublicPreviewAPI::class)
class FirebaseInferenceBackend(
    private val cloudModel: String,
) : InferenceBackend {

    override val id: String = "firebase"
    private val tag = "VeronicaAI"

    private val ai: FirebaseAI by lazy {
        Firebase.ai(backend = GenerativeBackend.googleAI())
    }

    private fun onDeviceModel() = ai.generativeModel(
        modelName = cloudModel,
        onDeviceConfig = OnDeviceConfig(FirebaseInferenceMode.ONLY_ON_DEVICE),
    )

    private fun cloudModelInstance() = ai.generativeModel(
        modelName = cloudModel,
        onDeviceConfig = OnDeviceConfig.IN_CLOUD,
    )

    override suspend fun availability(): Availability {
        if (!FirebaseBootstrap.configured) {
            return Availability(
                onDevice = OnDeviceStatus(
                    available = false,
                    simulated = false,
                    label = "No on-device model",
                    detail = "Firebase is not configured, so hybrid inference is unavailable.",
                ),
                cloud = CloudStatus(
                    available = false,
                    label = "Cloud unavailable",
                    detail = "Add Firebase credentials to local.properties or google-services.json.",
                ),
                probedAt = System.currentTimeMillis(),
            )
        }

        val status = runCatching { onDeviceModel().onDeviceExtension?.checkStatus() }
            .onFailure { Log.w(tag, "on-device status probe failed", it) }
            .getOrNull()

        val onDevice = when (status) {
            OnDeviceModelStatus.AVAILABLE -> OnDeviceStatus(
                true, false, "Gemini Nano", "On-device model is ready on this device.",
            )
            OnDeviceModelStatus.DOWNLOADABLE -> OnDeviceStatus(
                false, false, "Gemini Nano (not downloaded)",
                "Supported, but the model needs a one-time download.", downloadRequired = true,
            )
            OnDeviceModelStatus.DOWNLOADING -> OnDeviceStatus(
                false, false, "Gemini Nano (downloading)",
                "The model download is in progress.", downloadRequired = true,
            )
            OnDeviceModelStatus.UNAVAILABLE -> OnDeviceStatus(
                false, false, "No on-device model",
                "This device or OS version does not support Gemini Nano.",
            )
            null -> OnDeviceStatus(
                false, false, "On-device status unknown",
                "Could not read the on-device model state; treating it as unavailable.",
            )
            else -> OnDeviceStatus(
                false, false, "On-device status unknown",
                "Unexpected model state; treating it as unavailable.",
            )
        }

        return Availability(
            onDevice = onDevice,
            cloud = CloudStatus(true, "Cloud ready", "Cloud Gemini is available as the fallback."),
            probedAt = System.currentTimeMillis(),
        )
    }

    override suspend fun prepareOnDevice() {
        runCatching {
            onDeviceModel().onDeviceExtension?.download()?.toList()
        }.onFailure { Log.w(tag, "model download failed", it) }
    }

    override suspend fun generate(request: InferenceRequest): InferenceOutput {
        val prompt = if (request.source == InferenceSource.ON_DEVICE) {
            // On-device has no system instruction channel; fold it into the single turn.
            "${request.system}\n\n${request.prompt}"
        } else {
            "${request.system}\n\n---\n\n${request.prompt}"
        }

        val model = if (request.source == InferenceSource.ON_DEVICE) onDeviceModel() else cloudModelInstance()
        val response = model.generateContent(prompt)

        val source = when (response.inferenceSource) {
            FirebaseInferenceSource.ON_DEVICE -> InferenceSource.ON_DEVICE
            FirebaseInferenceSource.IN_CLOUD -> InferenceSource.CLOUD
            else -> request.source
        }

        return InferenceOutput(
            text = response.text.orEmpty(),
            model = if (source == InferenceSource.ON_DEVICE) "gemini-nano" else cloudModel,
            actualSource = source,
        )
    }
}

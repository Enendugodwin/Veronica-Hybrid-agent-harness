package com.veronica.app.inference

import com.veronica.app.domain.InferenceSource
import com.veronica.app.domain.TaskType

/**
 * The inference seam on Android. One real implementation (Firebase AI Logic hybrid)
 * and one simulated implementation for demo mode. Neither is allowed to re-route:
 * the HybridEngine decides, the backend obeys.
 */

data class OnDeviceStatus(
    val available: Boolean,
    val simulated: Boolean,
    val label: String,
    val detail: String,
    val downloadRequired: Boolean = false,
)

data class CloudStatus(
    val available: Boolean,
    val label: String,
    val detail: String,
)

data class Availability(
    val onDevice: OnDeviceStatus,
    val cloud: CloudStatus,
    val probedAt: Long = 0L,
)

data class InferenceRequest(
    val prompt: String,
    val taskType: TaskType,
    val source: InferenceSource,
    val system: String,
)

data class InferenceOutput(
    val text: String,
    val model: String,
    val actualSource: InferenceSource? = null,
)

interface InferenceBackend {
    val id: String
    suspend fun availability(): Availability
    suspend fun generate(request: InferenceRequest): InferenceOutput
    suspend fun prepareOnDevice()
}

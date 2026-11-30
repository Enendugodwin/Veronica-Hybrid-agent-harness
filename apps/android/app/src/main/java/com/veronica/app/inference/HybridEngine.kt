package com.veronica.app.inference

import com.veronica.app.domain.InferenceErrorCode
import com.veronica.app.domain.InferenceMode
import com.veronica.app.domain.InferenceRouter
import com.veronica.app.domain.InferenceSource
import com.veronica.app.domain.RoutingDecision
import com.veronica.app.domain.RoutingInput
import com.veronica.app.domain.TaskType
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Hybrid inference engine (Android).
 *
 * Owns routing, fallback and the honest reporting of both. The pure decision lives in
 * `InferenceRouter`, which is unit-tested and mirrors the TypeScript implementation.
 */

data class EngineConfig(
    val defaultMode: InferenceMode = InferenceMode.PREFER_ON_DEVICE,
    val localOnlyMode: Boolean = false,
    val cloudModel: String = "gemini-2.5-flash",
)

data class EngineResult(
    val text: String,
    val source: InferenceSource,
    val model: String,
    val success: Boolean,
    val latencyMs: Long,
    val fellBack: Boolean,
    val reason: String,
    val taskType: TaskType,
    val error: String? = null,
    val code: InferenceErrorCode? = null,
    val recovery: String? = null,
)

class HybridEngine(
    private val backend: InferenceBackend,
    initial: EngineConfig = EngineConfig(),
) {
    private var config = initial

    private val _availability = MutableStateFlow(
        Availability(
            onDevice = OnDeviceStatus(false, false, "Checking…", "Probing this device."),
            cloud = CloudStatus(false, "Checking…", "Probing cloud availability."),
        ),
    )
    val availability: StateFlow<Availability> = _availability.asStateFlow()

    val providerId: String get() = backend.id

    fun updateConfig(next: EngineConfig) {
        config = next
    }

    suspend fun probe(): Availability {
        val next = runCatching { backend.availability() }.getOrElse { err ->
            Availability(
                onDevice = OnDeviceStatus(false, false, "Probe failed", err.message ?: "Unknown error"),
                cloud = CloudStatus(false, "Probe failed", err.message ?: "Unknown error"),
                probedAt = System.currentTimeMillis(),
            )
        }
        _availability.value = next
        return next
    }

    suspend fun prepareOnDevice() {
        backend.prepareOnDevice()
        probe()
    }

    fun previewRoute(taskType: TaskType, isMultiTurn: Boolean, online: Boolean): RoutingDecision =
        InferenceRouter.resolve(
            RoutingInput(
                taskType = taskType,
                requestedMode = effectiveMode(),
                onDeviceAvailable = _availability.value.onDevice.available,
                isMultiTurn = isMultiTurn,
                online = online,
            ),
        )

    private fun effectiveMode(): InferenceMode =
        if (config.localOnlyMode) InferenceMode.ONLY_ON_DEVICE else config.defaultMode

    suspend fun run(
        prompt: String,
        taskType: TaskType,
        system: String,
        mode: InferenceMode? = null,
        isMultiTurn: Boolean = false,
        online: Boolean = true,
    ): EngineResult {
        val started = System.currentTimeMillis()
        // Local-only is a promise: it overrides even an explicit cloud request.
        val requested = if (config.localOnlyMode) InferenceMode.ONLY_ON_DEVICE else (mode ?: effectiveMode())

        if (_availability.value.probedAt == 0L) probe()

        val decision = InferenceRouter.resolve(
            RoutingInput(
                taskType = taskType,
                requestedMode = requested,
                onDeviceAvailable = _availability.value.onDevice.available,
                isMultiTurn = isMultiTurn,
                online = online,
            ),
        )

        return when (decision) {
            is RoutingDecision.Refused -> EngineResult(
                text = "",
                source = InferenceSource.CLOUD,
                model = "none",
                success = false,
                latencyMs = System.currentTimeMillis() - started,
                fellBack = false,
                reason = decision.message,
                taskType = taskType,
                error = decision.message,
                code = decision.code,
                recovery = decision.recovery,
            )

            is RoutingDecision.Ok -> {
                val plan = decision.plan
                suspend fun resultFor(source: InferenceSource, fellBack: Boolean, reason: String) =
                    runCatching {
                        backend.generate(
                            InferenceRequest(
                                prompt = prompt,
                                taskType = taskType,
                                source = source,
                                system = system,
                            ),
                        )
                    }.map { output ->
                        EngineResult(
                            text = output.text,
                            source = output.actualSource ?: source,
                            model = output.model,
                            success = true,
                            latencyMs = System.currentTimeMillis() - started,
                            fellBack = fellBack,
                            reason = reason,
                            taskType = taskType,
                        )
                    }

                val first = resultFor(plan.source, plan.fellBack, plan.reason)
                first.getOrNull()?.let { return it }

                val failure = first.exceptionOrNull()
                val message = failure?.message ?: "Unknown inference error"

                // Adaptive fallback inside PREFER_ON_DEVICE only. ONLY_ON_DEVICE must fail
                // loudly — that is a privacy boundary, not a performance preference.
                val canFallBack = plan.source == InferenceSource.ON_DEVICE &&
                    requested == InferenceMode.PREFER_ON_DEVICE &&
                    _availability.value.cloud.available

                if (canFallBack) {
                    val retry = resultFor(InferenceSource.CLOUD, true, "${plan.reason} On-device call failed ($message); retried in cloud.")
                    retry.getOrNull()?.let { return it }
                    return EngineResult(
                        text = "",
                        source = InferenceSource.CLOUD,
                        model = "none",
                        success = false,
                        latencyMs = System.currentTimeMillis() - started,
                        fellBack = true,
                        reason = "Both on-device and cloud inference failed.",
                        taskType = taskType,
                        error = retry.exceptionOrNull()?.message ?: message,
                    )
                }

                EngineResult(
                    text = "",
                    source = plan.source,
                    model = "none",
                    success = false,
                    latencyMs = System.currentTimeMillis() - started,
                    fellBack = plan.fellBack,
                    reason = "Inference failed on ${plan.source.name.lowercase()}.",
                    taskType = taskType,
                    error = message,
                )
            }
        }
    }
}

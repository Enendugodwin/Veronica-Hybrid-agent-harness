package com.veronica.app.domain

/**
 * Capability matrix and routing policy.
 *
 * Kotlin mirror of `packages/contracts/src/{inference,routing}.ts`. The two
 * implementations are kept honest by `InferenceRouterTest` here and `routing.test.ts`
 * there — same inputs, same decisions.
 */

data class TaskCapability(
    val localCapable: Boolean,
    val cloudReason: String? = null,
    val defaultMode: InferenceMode,
)

data class AttachmentKind(val value: String) {
    companion object {
        val IMAGE = AttachmentKind("image")
        val PDF = AttachmentKind("pdf")
        val AUDIO = AttachmentKind("audio")
        val VIDEO = AttachmentKind("video")
        val TEXT = AttachmentKind("text")
    }
}

object TaskCapabilities {
    val map: Map<TaskType, TaskCapability> = mapOf(
        TaskType.SUMMARIZE to TaskCapability(true, defaultMode = InferenceMode.PREFER_ON_DEVICE),
        TaskType.CLASSIFY to TaskCapability(true, defaultMode = InferenceMode.PREFER_ON_DEVICE),
        TaskType.EXTRACT_TASKS to TaskCapability(true, defaultMode = InferenceMode.PREFER_ON_DEVICE),
        TaskType.REWRITE to TaskCapability(true, defaultMode = InferenceMode.PREFER_ON_DEVICE),
        TaskType.SENSITIVE to TaskCapability(true, defaultMode = InferenceMode.ONLY_ON_DEVICE),
        TaskType.VISION to TaskCapability(true, defaultMode = InferenceMode.PREFER_ON_DEVICE),
        TaskType.RESEARCH to TaskCapability(
            false,
            "Research needs live retrieval and multi-step reasoning.",
            InferenceMode.PREFER_IN_CLOUD,
        ),
        TaskType.CHAT to TaskCapability(
            false,
            "Multi-turn conversation state is cloud-only on both platforms.",
            InferenceMode.PREFER_IN_CLOUD,
        ),
        TaskType.DOCUMENT_ANALYSIS to TaskCapability(
            false,
            "PDF and long-document analysis are cloud-only.",
            InferenceMode.PREFER_IN_CLOUD,
        ),
        TaskType.TOOL_CALLING to TaskCapability(
            false,
            "Function/tool calling is cloud-only.",
            InferenceMode.PREFER_IN_CLOUD,
        ),
    )
}

data class RoutingInput(
    val taskType: TaskType,
    val requestedMode: InferenceMode,
    val onDeviceAvailable: Boolean,
    val isMultiTurn: Boolean = false,
    val attachmentKinds: List<AttachmentKind> = emptyList(),
    val online: Boolean = true,
)

data class InferencePlan(
    val source: InferenceSource,
    val effectiveMode: InferenceMode,
    val fellBack: Boolean,
    val reason: String,
)

enum class InferenceErrorCode {
    ON_DEVICE_UNAVAILABLE,
    TASK_REQUIRES_CLOUD,
    MULTI_TURN_REQUIRES_CLOUD,
    ATTACHMENT_REQUIRES_CLOUD,
    OFFLINE_CLOUD_UNAVAILABLE,
}

sealed interface RoutingDecision {
    data class Ok(val plan: InferencePlan) : RoutingDecision
    data class Refused(
        val code: InferenceErrorCode,
        val message: String,
        val recovery: String,
    ) : RoutingDecision
}

data class Eligibility(val eligible: Boolean, val reason: String)

object InferenceRouter {
    private val cloudOnlyAttachments = setOf("pdf", "audio", "video")

    fun localEligibility(input: RoutingInput): Eligibility {
        val caps = TaskCapabilities.map.getValue(input.taskType)

        if (!caps.localCapable) {
            return Eligibility(false, caps.cloudReason ?: "${input.taskType} requires cloud inference.")
        }
        if (input.isMultiTurn) {
            return Eligibility(
                false,
                "On-device inference is single-turn only; this conversation needs cloud.",
            )
        }
        val blocking = input.attachmentKinds.map { it.value }.filter { it in cloudOnlyAttachments }
        if (blocking.isNotEmpty()) {
            return Eligibility(false, "${blocking.joinToString(", ")} input is cloud-only on-device today.")
        }
        if (!input.onDeviceAvailable) {
            return Eligibility(false, "Gemini Nano is not available on this device/browser.")
        }
        return Eligibility(true, "Runs fully on this device.")
    }

    fun resolve(input: RoutingInput): RoutingDecision {
        val online = input.online
        val eligibility = localEligibility(input)

        return when (input.requestedMode) {
            InferenceMode.ONLY_ON_DEVICE -> {
                if (!input.onDeviceAvailable) {
                    return RoutingDecision.Refused(
                        InferenceErrorCode.ON_DEVICE_UNAVAILABLE,
                        "On-device only was requested, but Gemini Nano is not available here.",
                        "Switch to Prefer cloud, or use a supported Chrome/Android device.",
                    )
                }
                if (!eligibility.eligible) {
                    val caps = TaskCapabilities.map.getValue(input.taskType)
                    val code = when {
                        !caps.localCapable -> InferenceErrorCode.TASK_REQUIRES_CLOUD
                        input.isMultiTurn -> InferenceErrorCode.MULTI_TURN_REQUIRES_CLOUD
                        input.attachmentKinds.any { it.value in cloudOnlyAttachments } ->
                            InferenceErrorCode.ATTACHMENT_REQUIRES_CLOUD
                        else -> InferenceErrorCode.TASK_REQUIRES_CLOUD
                    }
                    return RoutingDecision.Refused(
                        code,
                        eligibility.reason,
                        "Switch to Prefer cloud for this request. Veronica will not send it anywhere without your say-so.",
                    )
                }
                RoutingDecision.Ok(
                    InferencePlan(
                        InferenceSource.ON_DEVICE,
                        InferenceMode.ONLY_ON_DEVICE,
                        false,
                        "On-device only — nothing leaves this device.",
                    ),
                )
            }

            InferenceMode.PREFER_ON_DEVICE -> {
                if (eligibility.eligible) {
                    RoutingDecision.Ok(
                        InferencePlan(
                            InferenceSource.ON_DEVICE,
                            InferenceMode.PREFER_ON_DEVICE,
                            false,
                            "Preferred on-device inference is available for this task.",
                        ),
                    )
                } else if (!online) {
                    RoutingDecision.Refused(
                        InferenceErrorCode.OFFLINE_CLOUD_UNAVAILABLE,
                        "You are offline and this request needs the cloud (${eligibility.reason}).",
                        "Reconnect, or ask something on-device can answer.",
                    )
                } else {
                    RoutingDecision.Ok(
                        InferencePlan(
                            InferenceSource.CLOUD,
                            InferenceMode.PREFER_ON_DEVICE,
                            true,
                            "Cloud fallback: ${eligibility.reason}",
                        ),
                    )
                }
            }

            InferenceMode.PREFER_IN_CLOUD -> {
                when {
                    online -> RoutingDecision.Ok(
                        InferencePlan(
                            InferenceSource.CLOUD,
                            InferenceMode.PREFER_IN_CLOUD,
                            false,
                            "Cloud inference selected.",
                        ),
                    )
                    eligibility.eligible -> RoutingDecision.Ok(
                        InferencePlan(
                            InferenceSource.ON_DEVICE,
                            InferenceMode.PREFER_IN_CLOUD,
                            true,
                            "Offline, so this ran on-device instead of in the cloud.",
                        ),
                    )
                    else -> RoutingDecision.Refused(
                        InferenceErrorCode.OFFLINE_CLOUD_UNAVAILABLE,
                        "You are offline and this request requires cloud inference.",
                        "Reconnect and retry.",
                    )
                }
            }

            InferenceMode.ONLY_IN_CLOUD -> {
                if (!online) {
                    RoutingDecision.Refused(
                        InferenceErrorCode.OFFLINE_CLOUD_UNAVAILABLE,
                        "Cloud-only mode was requested while offline.",
                        "Reconnect and retry.",
                    )
                } else {
                    RoutingDecision.Ok(
                        InferencePlan(
                            InferenceSource.CLOUD,
                            InferenceMode.ONLY_IN_CLOUD,
                            false,
                            "Cloud-only mode.",
                        ),
                    )
                }
            }
        }
    }

    fun inferTaskType(prompt: String): TaskType {
        val p = prompt.lowercase().trim()
        return when {
            Regex("""\b(summar|tl;dr|shorten)\w*""").containsMatchIn(p) -> TaskType.SUMMARIZE
            Regex("""\b(classif|categor|label|sentiment)\w*""").containsMatchIn(p) -> TaskType.CLASSIFY
            Regex("""\b(extract|pull out|list) .*(task|todo|action item)""").containsMatchIn(p) ->
                TaskType.EXTRACT_TASKS
            Regex("""\b(rewrite|rephrase|polish|proofread)\w*""").containsMatchIn(p) -> TaskType.REWRITE
            Regex("""\b(research|investigate|find out|compare|sources?)\b""").containsMatchIn(p) ->
                TaskType.RESEARCH
            Regex("""\b(pdf|document|contract|report file)\b""").containsMatchIn(p) ->
                TaskType.DOCUMENT_ANALYSIS
            else -> TaskType.CHAT
        }
    }
}

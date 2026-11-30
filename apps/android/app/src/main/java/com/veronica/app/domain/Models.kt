package com.veronica.app.domain

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * Domain models. Field names and wire values match the TypeScript contracts in
 * `packages/contracts` exactly, because both clients read and write the same
 * Firestore documents.
 */

@Serializable
enum class InferenceMode { PREFER_ON_DEVICE, ONLY_ON_DEVICE, PREFER_IN_CLOUD, ONLY_IN_CLOUD }

@Serializable
enum class InferenceSource { ON_DEVICE, CLOUD }

@Serializable
enum class TaskType {
    SUMMARIZE, CLASSIFY, EXTRACT_TASKS, REWRITE, SENSITIVE, VISION,
    RESEARCH, CHAT, DOCUMENT_ANALYSIS, TOOL_CALLING,
}

@Serializable
enum class MessageRole(val wire: String) {
    @SerialName("user") USER("user"),
    @SerialName("assistant") ASSISTANT("assistant"),
    @SerialName("system") SYSTEM("system"),
    @SerialName("tool") TOOL("tool");

    companion object {
        fun fromWire(value: String?): MessageRole =
            entries.firstOrNull { it.wire == value } ?: USER
    }
}

@Serializable
enum class SourceLabel(val wire: String) {
    @SerialName("ON_DEVICE") ON_DEVICE("ON_DEVICE"),
    @SerialName("CLOUD") CLOUD("CLOUD"),
    @SerialName("NONE") NONE("NONE");

    companion object {
        fun fromWire(value: String?): SourceLabel =
            entries.firstOrNull { it.wire == value } ?: NONE
    }
}

@Serializable
enum class MemoryCategory(val wire: String) {
    @SerialName("conversation") CONVERSATION("conversation"),
    @SerialName("preference") PREFERENCE("preference"),
    @SerialName("project") PROJECT("project"),
    @SerialName("knowledge") KNOWLEDGE("knowledge");

    companion object {
        fun fromWire(value: String?): MemoryCategory =
            entries.firstOrNull { it.wire == value } ?: PROJECT
    }
}

@Serializable
enum class Sensitivity(val wire: String) {
    @SerialName("normal") NORMAL("normal"),
    @SerialName("private") PRIVATE("private");

    companion object {
        fun fromWire(value: String?): Sensitivity =
            entries.firstOrNull { it.wire == value } ?: NORMAL
    }
}

@Serializable
enum class TaskStatus(val wire: String) {
    @SerialName("draft") DRAFT("draft"),
    @SerialName("planning") PLANNING("planning"),
    @SerialName("awaiting_approval") AWAITING_APPROVAL("awaiting_approval"),
    @SerialName("running") RUNNING("running"),
    @SerialName("paused") PAUSED("paused"),
    @SerialName("completed") COMPLETED("completed"),
    @SerialName("failed") FAILED("failed"),
    @SerialName("cancelled") CANCELLED("cancelled");

    val isTerminal: Boolean get() = this == COMPLETED || this == FAILED || this == CANCELLED

    companion object {
        fun fromWire(value: String?): TaskStatus =
            entries.firstOrNull { it.wire == value } ?: DRAFT
    }
}

@Serializable
enum class StepStatus(val wire: String) {
    @SerialName("pending") PENDING("pending"),
    @SerialName("running") RUNNING("running"),
    @SerialName("awaiting_approval") AWAITING_APPROVAL("awaiting_approval"),
    @SerialName("done") DONE("done"),
    @SerialName("failed") FAILED("failed"),
    @SerialName("skipped") SKIPPED("skipped");

    companion object {
        fun fromWire(value: String?): StepStatus =
            entries.firstOrNull { it.wire == value } ?: PENDING
    }
}

@Serializable
enum class ToolId(val wire: String) {
    @SerialName("memory.search") MEMORY_SEARCH("memory.search"),
    @SerialName("memory.write") MEMORY_WRITE("memory.write"),
    @SerialName("tasks.create") TASKS_CREATE("tasks.create"),
    @SerialName("research.web") RESEARCH_WEB("research.web"),
    @SerialName("device.info") DEVICE_INFO("device.info"),
    @SerialName("security.insights") SECURITY_INSIGHTS("security.insights");

    companion object {
        fun fromWire(value: String?): ToolId? =
            entries.firstOrNull { it.wire == value }
    }
}

@Serializable
enum class AgentId(val wire: String) {
    @SerialName("orchestrator") ORCHESTRATOR("orchestrator"),
    @SerialName("research") RESEARCH("research"),
    @SerialName("knowledge") KNOWLEDGE("knowledge"),
    @SerialName("productivity") PRODUCTIVITY("productivity"),
    @SerialName("communication") COMMUNICATION("communication"),
    @SerialName("device") DEVICE("device"),
    @SerialName("security") SECURITY("security");

    companion object {
        fun fromWire(value: String?): AgentId =
            entries.firstOrNull { it.wire == value } ?: KNOWLEDGE
    }
}

@Serializable
data class Attachment(
    val id: String,
    val kind: String,
    val name: String,
    val mimeType: String,
)

@Serializable
data class ChatMessage(
    val id: String,
    val conversationId: String,
    val uid: String,
    val role: MessageRole,
    val text: String,
    val source: SourceLabel,
    val model: String? = null,
    val reason: String? = null,
    val attachments: List<Attachment> = emptyList(),
    val deviceId: String,
    val createdAt: Long,
)

@Serializable
data class Conversation(
    val id: String,
    val uid: String,
    val title: String,
    val summary: String? = null,
    val lastMessagePreview: String? = null,
    val messageCount: Int,
    val pinned: Boolean,
    val originDeviceId: String,
    val createdAt: Long,
    val updatedAt: Long,
    val version: Int,
)

@Serializable
data class MemoryRecord(
    val id: String,
    val uid: String,
    val category: MemoryCategory,
    val title: String,
    val content: String,
    val tags: List<String> = emptyList(),
    val sensitivity: Sensitivity = Sensitivity.NORMAL,
    val pinned: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long,
)

@Serializable
data class PlanStep(
    val id: String,
    val index: Int,
    val title: String,
    val tool: ToolId? = null,
    val args: Map<String, String> = emptyMap(),
    val status: StepStatus,
    val output: String? = null,
    val error: String? = null,
    val startedAt: Long? = null,
    val completedAt: Long? = null,
)

@Serializable
data class VeronicaTask(
    val id: String,
    val uid: String,
    val conversationId: String? = null,
    val title: String,
    val goal: String,
    val agent: AgentId,
    val status: TaskStatus,
    val steps: List<PlanStep> = emptyList(),
    val result: String? = null,
    val originDeviceId: String,
    val activeDeviceId: String? = null,
    val needsApproval: Boolean = false,
    val createdAt: Long,
    val updatedAt: Long,
    val version: Int,
) {
    val progressPercent: Int
        get() {
            if (steps.isEmpty()) return 0
            val done = steps.count { it.status == StepStatus.DONE || it.status == StepStatus.SKIPPED }
            return (done * 100) / steps.size
        }
}

@Serializable
data class DeviceCapabilities(
    val onDeviceAI: Boolean = false,
    val camera: Boolean = false,
    val microphone: Boolean = false,
    val notifications: Boolean = false,
    val offlineQueue: Boolean = true,
)

@Serializable
data class DeviceRecord(
    val id: String,
    val uid: String,
    val name: String,
    val platform: String,
    val appVersion: String,
    val environment: String,
    val capabilities: DeviceCapabilities,
    val lastActiveAt: Long,
    val registeredAt: Long,
)

@Serializable
data class AiPreferences(
    val defaultMode: InferenceMode = InferenceMode.PREFER_ON_DEVICE,
    val cloudModel: String = "gemini-2.5-flash",
    val cloudFallbackAllowed: Boolean = true,
    val showInferenceSource: Boolean = true,
    val streamingEnabled: Boolean = true,
)

@Serializable
data class PrivacySettings(
    val localOnlyMode: Boolean = false,
    val requireMemoryApproval: Boolean = true,
    val requireNetworkApproval: Boolean = false,
    val retentionDays: Int = 0,
)

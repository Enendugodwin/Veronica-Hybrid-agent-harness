package com.veronica.app.data

import com.veronica.app.domain.AgentId
import com.veronica.app.domain.Attachment
import com.veronica.app.domain.ChatMessage
import com.veronica.app.domain.Conversation
import com.veronica.app.domain.DeviceCapabilities
import com.veronica.app.domain.DeviceRecord
import com.veronica.app.domain.MemoryCategory
import com.veronica.app.domain.MemoryRecord
import com.veronica.app.domain.MessageRole
import com.veronica.app.domain.PlanStep
import com.veronica.app.domain.Sensitivity
import com.veronica.app.domain.SourceLabel
import com.veronica.app.domain.StepStatus
import com.veronica.app.domain.TaskStatus
import com.veronica.app.domain.ToolId
import com.veronica.app.domain.VeronicaTask

/**
 * Firestore document <-> domain mapping.
 *
 * Field names and string values must match `apps/web/src/data/firestoreBackend.ts`
 * exactly; this is what makes a task started in the browser continue on the phone.
 */

private fun Map<String, Any?>.str(key: String): String? = this[key] as? String
private fun Map<String, Any?>.num(key: String): Long? = (this[key] as? Number)?.toLong()
private fun Map<String, Any?>.int(key: String): Int? = (this[key] as? Number)?.toInt()
private fun Map<String, Any?>.bool(key: String): Boolean? = this[key] as? Boolean
private fun Map<String, Any?>.strList(key: String): List<String> =
    (this[key] as? List<*>)?.mapNotNull { it as? String } ?: emptyList()

@Suppress("UNCHECKED_CAST")
private fun Map<String, Any?>.mapList(key: String): List<Map<String, Any?>> =
    (this[key] as? List<*>)?.mapNotNull { it as? Map<String, Any?> } ?: emptyList()

fun Conversation.toMap(): Map<String, Any?> = buildMap {
    put("id", id)
    put("uid", uid)
    put("title", title)
    summary?.let { put("summary", it) }
    lastMessagePreview?.let { put("lastMessagePreview", it) }
    put("messageCount", messageCount)
    put("pinned", pinned)
    put("originDeviceId", originDeviceId)
    put("createdAt", createdAt)
    put("updatedAt", updatedAt)
    put("version", version)
}

fun conversationFromMap(map: Map<String, Any?>): Conversation? {
    val id = map.str("id") ?: return null
    val uid = map.str("uid") ?: return null
    return Conversation(
        id = id,
        uid = uid,
        title = map.str("title") ?: "Untitled",
        summary = map.str("summary"),
        lastMessagePreview = map.str("lastMessagePreview"),
        messageCount = map.int("messageCount") ?: 0,
        pinned = map.bool("pinned") ?: false,
        originDeviceId = map.str("originDeviceId") ?: "unknown",
        createdAt = map.num("createdAt") ?: 0L,
        updatedAt = map.num("updatedAt") ?: 0L,
        version = map.int("version") ?: 0,
    )
}

fun ChatMessage.toMap(): Map<String, Any?> = buildMap {
    put("id", id)
    put("conversationId", conversationId)
    put("uid", uid)
    put("role", role.wire)
    put("text", text)
    put("source", source.wire)
    model?.let { put("model", it) }
    reason?.let { put("reason", it) }
    if (attachments.isNotEmpty()) {
        put("attachments", attachments.map {
            mapOf("id" to it.id, "kind" to it.kind, "name" to it.name, "mimeType" to it.mimeType)
        })
    }
    put("deviceId", deviceId)
    put("createdAt", createdAt)
}

fun messageFromMap(map: Map<String, Any?>): ChatMessage? {
    val id = map.str("id") ?: return null
    val conversationId = map.str("conversationId") ?: return null
    val uid = map.str("uid") ?: return null
    return ChatMessage(
        id = id,
        conversationId = conversationId,
        uid = uid,
        role = MessageRole.fromWire(map.str("role")),
        text = map.str("text") ?: "",
        source = SourceLabel.fromWire(map.str("source")),
        model = map.str("model"),
        reason = map.str("reason"),
        attachments = map.mapList("attachments").mapNotNull { a ->
            val aid = a.str("id") ?: return@mapNotNull null
            Attachment(
                id = aid,
                kind = a.str("kind") ?: "image",
                name = a.str("name") ?: "",
                mimeType = a.str("mimeType") ?: "image/jpeg",
            )
        },
        deviceId = map.str("deviceId") ?: "unknown",
        createdAt = map.num("createdAt") ?: 0L,
    )
}

fun MemoryRecord.toMap(): Map<String, Any?> = mapOf(
    "id" to id,
    "uid" to uid,
    "category" to category.wire,
    "title" to title,
    "content" to content,
    "tags" to tags,
    "sensitivity" to sensitivity.wire,
    "pinned" to pinned,
    "createdAt" to createdAt,
    "updatedAt" to updatedAt,
)

fun memoryFromMap(map: Map<String, Any?>): MemoryRecord? {
    val id = map.str("id") ?: return null
    val uid = map.str("uid") ?: return null
    return MemoryRecord(
        id = id,
        uid = uid,
        category = MemoryCategory.fromWire(map.str("category")),
        title = map.str("title") ?: "Untitled",
        content = map.str("content") ?: "",
        tags = map.strList("tags"),
        sensitivity = Sensitivity.fromWire(map.str("sensitivity")),
        pinned = map.bool("pinned") ?: false,
        createdAt = map.num("createdAt") ?: 0L,
        updatedAt = map.num("updatedAt") ?: 0L,
    )
}

fun PlanStep.toMap(): Map<String, Any?> = buildMap {
    put("id", id)
    put("index", index)
    put("title", title)
    tool?.let { put("tool", it.wire) }
    if (args.isNotEmpty()) put("args", args)
    put("status", status.wire)
    output?.let { put("output", it) }
    error?.let { put("error", it) }
    startedAt?.let { put("startedAt", it) }
    completedAt?.let { put("completedAt", it) }
}

fun stepFromMap(map: Map<String, Any?>): PlanStep? {
    val id = map.str("id") ?: return null
    val rawArgs = map["args"]
    val args: Map<String, String> = if (rawArgs is Map<*, *>) {
        rawArgs.entries.mapNotNull { (k, v) ->
            val key = k as? String ?: return@mapNotNull null
            key to (v?.toString() ?: "")
        }.toMap()
    } else {
        emptyMap()
    }
    return PlanStep(
        id = id,
        index = map.int("index") ?: 0,
        title = map.str("title") ?: "Step",
        tool = ToolId.fromWire(map.str("tool")),
        args = args,
        status = StepStatus.fromWire(map.str("status")),
        output = map.str("output"),
        error = map.str("error"),
        startedAt = map.num("startedAt"),
        completedAt = map.num("completedAt"),
    )
}

fun VeronicaTask.toMap(): Map<String, Any?> = buildMap {
    put("id", id)
    put("uid", uid)
    conversationId?.let { put("conversationId", it) }
    put("title", title)
    put("goal", goal)
    put("agent", agent.wire)
    put("status", status.wire)
    put("steps", steps.map { it.toMap() })
    result?.let { put("result", it) }
    put("originDeviceId", originDeviceId)
    activeDeviceId?.let { put("activeDeviceId", it) }
    put("needsApproval", needsApproval)
    put("createdAt", createdAt)
    put("updatedAt", updatedAt)
    put("version", version)
}

fun taskFromMap(map: Map<String, Any?>): VeronicaTask? {
    val id = map.str("id") ?: return null
    val uid = map.str("uid") ?: return null
    return VeronicaTask(
        id = id,
        uid = uid,
        conversationId = map.str("conversationId"),
        title = map.str("title") ?: "Task",
        goal = map.str("goal") ?: "",
        agent = AgentId.fromWire(map.str("agent")),
        status = TaskStatus.fromWire(map.str("status")),
        steps = map.mapList("steps").mapNotNull { stepFromMap(it) },
        result = map.str("result"),
        originDeviceId = map.str("originDeviceId") ?: "unknown",
        activeDeviceId = map.str("activeDeviceId"),
        needsApproval = map.bool("needsApproval") ?: false,
        createdAt = map.num("createdAt") ?: 0L,
        updatedAt = map.num("updatedAt") ?: 0L,
        version = map.int("version") ?: 0,
    )
}

fun DeviceRecord.toMap(): Map<String, Any?> = mapOf(
    "id" to id,
    "uid" to uid,
    "name" to name,
    "platform" to platform,
    "appVersion" to appVersion,
    "environment" to environment,
    "capabilities" to mapOf(
        "onDeviceAI" to capabilities.onDeviceAI,
        "camera" to capabilities.camera,
        "microphone" to capabilities.microphone,
        "notifications" to capabilities.notifications,
        "offlineQueue" to capabilities.offlineQueue,
    ),
    "lastActiveAt" to lastActiveAt,
    "registeredAt" to registeredAt,
)

fun deviceFromMap(map: Map<String, Any?>): DeviceRecord? {
    val id = map.str("id") ?: return null
    val uid = map.str("uid") ?: return null
    @Suppress("UNCHECKED_CAST")
    val caps = map["capabilities"] as? Map<String, Any?> ?: emptyMap()
    return DeviceRecord(
        id = id,
        uid = uid,
        name = map.str("name") ?: "Device",
        platform = map.str("platform") ?: "android",
        appVersion = map.str("appVersion") ?: "0.0.0",
        environment = map.str("environment") ?: "Android",
        capabilities = DeviceCapabilities(
            onDeviceAI = caps.bool("onDeviceAI") ?: false,
            camera = caps.bool("camera") ?: false,
            microphone = caps.bool("microphone") ?: false,
            notifications = caps.bool("notifications") ?: false,
            offlineQueue = caps.bool("offlineQueue") ?: false,
        ),
        lastActiveAt = map.num("lastActiveAt") ?: 0L,
        registeredAt = map.num("registeredAt") ?: 0L,
    )
}

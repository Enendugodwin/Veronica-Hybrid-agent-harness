package com.veronica.app.agents

import com.veronica.app.domain.AgentId
import com.veronica.app.domain.MemoryCategory
import com.veronica.app.domain.MemoryRecord
import com.veronica.app.domain.PlanStep
import com.veronica.app.domain.PrivacySettings
import com.veronica.app.domain.Sensitivity
import com.veronica.app.domain.StepStatus
import com.veronica.app.domain.TaskStatus
import com.veronica.app.domain.TaskType
import com.veronica.app.domain.ToolId
import com.veronica.app.domain.VeronicaTask
import com.veronica.app.inference.EngineResult
import com.veronica.app.inference.HybridEngine
import java.util.UUID

/**
 * Agent execution engine (Android).
 *
 * Same eight beats as the web client: understand, plan, check permissions, select
 * tools, execute, verify, synchronise, report. One orchestrator, small tool set.
 */

data class PlannedStep(
    val title: String,
    val tool: ToolId?,
    val args: Map<String, String> = emptyMap(),
)

data class AgentPlan(
    val goal: String,
    val agent: AgentId,
    val steps: List<PlannedStep>,
)

interface AgentToolContext {
    val uid: String
    val deviceId: String
    val memories: List<MemoryRecord>
    val privacy: PrivacySettings
    suspend fun saveMemory(memory: MemoryRecord)
    suspend fun saveTask(task: VeronicaTask)
    suspend fun log(message: String)
    suspend fun runInference(
        prompt: String,
        taskType: TaskType,
        mode: com.veronica.app.domain.InferenceMode?,
        system: String,
    ): EngineResult
}

object Planner {
    fun heuristic(goal: String): AgentPlan {
        val g = goal.lowercase()
        return when {
            Regex("""\b(research|investigate|find out|look up|compare|sources?)\b""").containsMatchIn(g) ->
                AgentPlan(
                    goal = goal,
                    agent = AgentId.RESEARCH,
                    steps = listOf(
                        PlannedStep("Check what you already know", ToolId.MEMORY_SEARCH, mapOf("query" to goal.take(80))),
                        PlannedStep("Research in the cloud", ToolId.RESEARCH_WEB, mapOf("query" to goal)),
                        PlannedStep("Save the findings", ToolId.MEMORY_WRITE, mapOf("title" to "Research: ${goal.take(60)}", "category" to "knowledge")),
                    ),
                )

            Regex("""\b(remind|schedule|todo|to-do|task|deadline|book|plan my)\b""").containsMatchIn(g) ->
                AgentPlan(
                    goal = goal,
                    agent = AgentId.PRODUCTIVITY,
                    steps = listOf(
                        PlannedStep("Create the task", ToolId.TASKS_CREATE, mapOf("title" to goal.take(110))),
                        PlannedStep("Save any preferences for later", ToolId.MEMORY_WRITE, mapOf("title" to "Scheduling preference", "category" to "preference")),
                    ),
                )

            Regex("""\b(device|battery|storage|phone|tablet)\b""").containsMatchIn(g) ->
                AgentPlan(goal, AgentId.DEVICE, listOf(PlannedStep("Report device facts", ToolId.DEVICE_INFO)))

            Regex("""\b(security|secure|risk|permission|private|privacy)\b""").containsMatchIn(g) ->
                AgentPlan(goal, AgentId.SECURITY, listOf(PlannedStep("Run local security checks", ToolId.SECURITY_INSIGHTS)))

            else -> AgentPlan(
                goal = goal,
                agent = AgentId.KNOWLEDGE,
                steps = listOf(
                    PlannedStep("Search what you already know", ToolId.MEMORY_SEARCH, mapOf("query" to goal.take(80))),
                    PlannedStep("Answer from memory", null),
                ),
            )
        }
    }
}

class AgentEngine(private val engine: HybridEngine) {

    fun taskFromPlan(plan: AgentPlan, conversationId: String?, meta: AgentToolContext): VeronicaTask {
        val now = System.currentTimeMillis()
        val steps = plan.steps.mapIndexed { index, step ->
            PlanStep(
                id = "step_${UUID.randomUUID()}",
                index = index,
                title = step.title,
                tool = step.tool,
                args = step.args,
                status = StepStatus.PENDING,
            )
        }
        return VeronicaTask(
            id = "task_${UUID.randomUUID()}",
            uid = meta.uid,
            conversationId = conversationId,
            title = plan.steps.firstOrNull()?.title?.take(120) ?: plan.goal.take(120),
            goal = plan.goal,
            agent = plan.agent,
            status = TaskStatus.RUNNING,
            steps = steps,
            originDeviceId = meta.deviceId,
            activeDeviceId = meta.deviceId,
            createdAt = now,
            updatedAt = now,
            version = 1,
        )
    }

    private fun needsApproval(tool: ToolId?, privacy: PrivacySettings, approved: Set<String>, stepId: String): Boolean {
        if (tool == null || stepId in approved) return false
        return when (tool) {
            ToolId.MEMORY_WRITE -> privacy.requireMemoryApproval
            ToolId.RESEARCH_WEB -> privacy.requireNetworkApproval
            else -> false
        }
    }

    fun approvalReason(tool: ToolId?): String = when (tool) {
        ToolId.MEMORY_WRITE -> "This step writes something into your long-term memory."
        ToolId.RESEARCH_WEB -> "This step sends your question to cloud inference."
        else -> "This step needs your permission."
    }

    suspend fun execute(
        initial: VeronicaTask,
        ctx: AgentToolContext,
        approved: MutableSet<String>,
    ): VeronicaTask {
        var task = initial.copy(activeDeviceId = ctx.deviceId, status = TaskStatus.RUNNING, updatedAt = now(), version = initial.version + 1)
        ctx.saveTask(task)

        for (step in task.steps) {
            if (step.status != StepStatus.PENDING && step.status != StepStatus.RUNNING) continue

            if (needsApproval(step.tool, ctx.privacy, approved, step.id)) {
                task = task.patchStep(step.id) { it.copy(status = StepStatus.AWAITING_APPROVAL) }
                    .copy(status = TaskStatus.AWAITING_APPROVAL, needsApproval = true)
                ctx.saveTask(task)
                ctx.log("Waiting for approval: ${step.title}")
                return task
            }

            task = task.patchStep(step.id) { it.copy(status = StepStatus.RUNNING, startedAt = now()) }
            ctx.saveTask(task)
            ctx.log("Running: ${step.title}")

            val outcome = runCatching { runTool(step, task, ctx) }
            val updated = if (outcome.isSuccess) {
                task.patchStep(step.id) {
                    it.copy(status = StepStatus.DONE, output = outcome.getOrNull(), completedAt = now())
                }
            } else {
                task.patchStep(step.id) {
                    it.copy(status = StepStatus.FAILED, error = outcome.exceptionOrNull()?.message, completedAt = now())
                }
            }
            task = updated.copy(updatedAt = now(), version = updated.version + 1)
            ctx.saveTask(task)
        }

        val failed = task.steps.any { it.status == StepStatus.FAILED }
        val result = task.steps.filter { it.status == StepStatus.DONE }
            .mapNotNull { it.output }
            .joinToString("\n\n")
            .ifBlank { null }

        task = task.copy(
            status = if (failed) TaskStatus.FAILED else TaskStatus.COMPLETED,
            needsApproval = false,
            result = result,
            updatedAt = now(),
            version = task.version + 1,
        )
        ctx.saveTask(task)
        ctx.log(if (failed) "Task finished with errors." else "Task complete.")
        return task
    }

    private suspend fun runTool(step: PlanStep, task: VeronicaTask, ctx: AgentToolContext): String =
        when (step.tool) {
            ToolId.MEMORY_SEARCH -> {
                val query = step.args["query"].orEmpty()
                val found = ctx.memories.filter { memory ->
                    val haystack = "${memory.title} ${memory.content} ${memory.tags.joinToString(" ")}".lowercase()
                    query.lowercase().split(" ").filter { it.length > 2 }.any { haystack.contains(it) }
                }.take(6)
                if (found.isEmpty()) "No saved memory matched \"$query\"."
                else found.joinToString("\n") { "• ${it.title} [${it.category.wire}]\n  ${it.content}" }
            }

            ToolId.MEMORY_WRITE -> {
                val now = now()
                val title = step.args["title"]?.take(120) ?: "Untitled note"
                val memory = MemoryRecord(
                    id = "mem_${UUID.randomUUID()}",
                    uid = ctx.uid,
                    category = MemoryCategory.fromWire(step.args["category"] ?: "project"),
                    title = title,
                    content = step.output ?: title,
                    tags = listOf("agent"),
                    sensitivity = if (ctx.privacy.localOnlyMode) Sensitivity.PRIVATE else Sensitivity.NORMAL,
                    createdAt = now,
                    updatedAt = now,
                )
                ctx.saveMemory(memory)
                ctx.log("Saved memory \"$title\".")
                "Saved to memory as \"$title\"."
            }

            ToolId.TASKS_CREATE -> {
                val now = now()
                val title = step.args["title"]?.take(120) ?: "New task"
                ctx.saveTask(
                    VeronicaTask(
                        id = "task_${UUID.randomUUID()}",
                        uid = ctx.uid,
                        title = title,
                        goal = title,
                        agent = AgentId.PRODUCTIVITY,
                        status = TaskStatus.PLANNING,
                        originDeviceId = ctx.deviceId,
                        createdAt = now,
                        updatedAt = now,
                        version = 1,
                    ),
                )
                "Created task \"$title\"."
            }

            ToolId.RESEARCH_WEB -> {
                val res = ctx.runInference(
                    prompt = step.args["query"] ?: task.goal,
                    taskType = TaskType.RESEARCH,
                    mode = com.veronica.app.domain.InferenceMode.PREFER_IN_CLOUD,
                    system = "You are Veronica's Research Agent.",
                )
                ctx.log("Research finished via ${res.source.name.lowercase()}.")
                res.text.ifBlank { res.error ?: "Research produced no output." }
            }

            ToolId.DEVICE_INFO -> {
                val availability = engine.availability.value
                """
                |Device: ${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}
                |Android: ${android.os.Build.VERSION.RELEASE} (API ${android.os.Build.VERSION.SDK_INT})
                |On-device model: ${availability.onDevice.label}
                |Cloud: ${availability.cloud.label}
                """.trimMargin()
            }

            ToolId.SECURITY_INSIGHTS -> {
                val availability = engine.availability.value
                buildList {
                    if (availability.onDevice.simulated) {
                        add("• On-device inference is simulated; no local model is protecting content yet.")
                    }
                    if (ctx.privacy.localOnlyMode) {
                        add("• Local-only mode is on: cloud-requiring requests will be refused.")
                    }
                    val priv = ctx.memories.count { it.sensitivity == Sensitivity.PRIVATE }
                    if (priv > 0) add("• $priv memory item(s) are private and routed on-device only.")
                    if (isEmpty()) add("• No issues found in the checks Veronica can perform locally.")
                }.joinToString("\n")
            }

            null -> {
                val res = ctx.runInference(
                    prompt = task.goal,
                    taskType = TaskType.CHAT,
                    mode = null,
                    system = "You are Veronica. Answer directly using the supplied memory context.",
                )
                res.text.ifBlank { res.error ?: "No answer produced." }
            }
        }

    private fun now() = System.currentTimeMillis()

    private fun VeronicaTask.patchStep(stepId: String, patch: (PlanStep) -> PlanStep): VeronicaTask =
        copy(steps = steps.map { if (it.id == stepId) patch(it) else it })
}

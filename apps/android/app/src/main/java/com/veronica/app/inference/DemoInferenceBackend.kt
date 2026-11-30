package com.veronica.app.inference

import com.veronica.app.domain.InferenceSource
import com.veronica.app.domain.TaskType
import kotlinx.coroutines.delay

/**
 * Simulated backend for demo mode (no Firebase project).
 *
 * Honest by construction: every response says it is simulated, and the device
 * capability is reported as simulated rather than on-device. It exists so the
 * routing, memory, tasks and UI can be exercised end to end before a project exists.
 */
class DemoInferenceBackend : InferenceBackend {

    override val id: String = "demo"

    override suspend fun availability(): Availability = Availability(
        onDevice = OnDeviceStatus(
            available = true,
            simulated = true,
            label = "Simulated local engine",
            detail = "No Firebase project configured. On-device inference is simulated locally.",
        ),
        cloud = CloudStatus(
            available = false,
            label = "Cloud unavailable",
            detail = "Add Firebase credentials to enable Firebase AI Logic.",
        ),
        probedAt = System.currentTimeMillis(),
    )

    override suspend fun prepareOnDevice() {
        delay(200)
    }

    override suspend fun generate(request: InferenceRequest): InferenceOutput {
        delay(if (request.source == InferenceSource.ON_DEVICE) 220 else 420)
        val text = when (request.taskType) {
            TaskType.SUMMARIZE -> summarize(request.prompt)
            TaskType.CLASSIFY -> classify(request.prompt)
            TaskType.EXTRACT_TASKS -> extractTasks(request.prompt)
            TaskType.REWRITE -> rewrite(request.prompt)
            TaskType.RESEARCH -> research(request.prompt)
            TaskType.SENSITIVE -> "Processed entirely on this device (simulated):\n\n${summarize(request.prompt)}"
            TaskType.DOCUMENT_ANALYSIS -> "**Simulated document analysis.**\n\n${summarize(request.prompt)}"
            TaskType.VISION -> "**Simulated vision.** A real run sends a single image to Gemini Nano on-device."
            TaskType.TOOL_CALLING -> "Planning is handled by the local orchestrator in demo mode."
            TaskType.CHAT -> chat(request.prompt)
        }
        return InferenceOutput(
            text = text,
            model = if (request.source == InferenceSource.ON_DEVICE) "demo-nano (simulated)" else "demo-cloud (simulated)",
            actualSource = request.source,
        )
    }

    private fun sentences(text: String): List<String> =
        text.replace(Regex("\\s+"), " ")
            .split(Regex("(?<=[.!?])\\s+"))
            .map { it.trim() }
            .filter { it.isNotEmpty() }

    private fun summarize(text: String): String {
        val parts = sentences(text)
        val clean = text.trim().ifEmpty { "Nothing to summarise." }
        if (parts.size <= 2) return "Summary: $clean"
        val kept = buildList {
            add(parts.first())
            parts.firstOrNull { it.any(Char::isDigit) }?.let { if (it != parts.first()) add(it) }
            add(parts.last())
        }
        return "Summary: ${kept.joinToString(" ")}\n\n(${parts.size} sentences condensed to ${kept.size}.)"
    }

    private fun classify(text: String): String {
        val t = text.lowercase()
        val positive = listOf("good", "great", "love", "excellent", "happy", "works", "fixed", "thanks")
        val negative = listOf("bad", "broken", "hate", "angry", "fail", "bug", "slow", "refund")
        val score = positive.count { t.contains(it) } - negative.count { t.contains(it) }
        return when {
            t.trim().endsWith("?") -> "question"
            score > 0 -> "positive"
            score < 0 -> "negative"
            else -> "neutral"
        }
    }

    private fun extractTasks(text: String): String {
        val lines = text.split(Regex("\\n|(?<=[.!?])\\s+"))
            .map { it.replace(Regex("^[-*•\\d.)\\s]+"), "").trim() }
            .filter { it.length in 3..160 }
        val actionish = lines.filter {
            Regex("^(send|email|call|write|review|fix|update|book|buy|plan|prepare|finish|ship|ask|check|schedule|draft|deploy|test|reply|pay|renew)\\b", RegexOption.IGNORE_CASE)
                .containsMatchIn(it)
        }
        val chosen = (actionish.ifEmpty { lines }).take(6)
        if (chosen.isEmpty()) return "No action items found in that text."
        return chosen.joinToString("\n") { "- ${it.replaceFirstChar { c -> c.uppercase() }}" }
    }

    private fun rewrite(text: String): String =
        text.replace(Regex("\\s+"), " ")
            .replace(Regex("\\s+([,.!?;:])"), "$1")
            .trim()
            .replaceFirstChar { it.uppercase() }

    private fun research(prompt: String): String = buildString {
        appendLine("**Short answer (simulated).** I cannot reach a real model or the live web in demo mode, so treat this as a pipeline demonstration.")
        appendLine()
        appendLine("**What a cloud run would do:**")
        appendLine("1. Ground the question against fresh sources instead of model memory.")
        appendLine("2. Separate established facts from contested claims.")
        appendLine("3. Return a short answer, then evidence, then next actions.")
        appendLine()
        appendLine("**Next actions**")
        appendLine("- Add Firebase credentials to enable real cloud inference.")
        appendLine("- Use a supported device for on-device Gemini Nano.")
        if (prompt.isNotBlank()) appendLine()
        if (prompt.isNotBlank()) append("You asked: \"${prompt.take(160)}\"")
    }

    private fun chat(prompt: String): String {
        val q = prompt.trim()
        val lower = q.lowercase()
        val note = "\n\n(Demo engine — add Firebase credentials for real model answers.)"
        val capabilities = listOf(
            "I can:",
            "- keep a conversation, and use what you said earlier in it",
            "- remember facts you save, and bring them back as context",
            "- plan a goal into steps and run the ones you approve (Agent mode)",
            "- summarise, rewrite, classify, pull out action items, and read a screenshot",
        ).joinToString("\n")

        if (q.isEmpty()) return "Ask me anything.$note"

        if (Regex("^(hi|hey|hello|good (morning|afternoon|evening)|yo)\\b").containsMatchIn(lower)) {
            val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
            val part = when {
                hour < 12 -> "Morning"
                hour < 18 -> "Afternoon"
                else -> "Evening"
            }
            return "$part. I'm Veronica.\n\n$capabilities\n\nWhat would you like to do?$note"
        }

        if (Regex("what can you (do|help)|^help$|capabilit").containsMatchIn(lower)) {
            return "$capabilities\n\nAsk a question, or switch on Agent mode and give me a goal.$note"
        }

        if (Regex("who are you|what are you").containsMatchIn(lower)) {
            return "I'm Veronica — your assistant. On this device I run Gemini Nano when it is available; " +
                "otherwise the cloud model takes over, and every reply says which one answered.$note"
        }

        if (Regex("thank|cheers|nice work|well done").containsMatchIn(lower)) return "Any time.$note"

        val focus = Regex("[a-zA-Z]{4,}")
            .findAll(q)
            .map { it.value.lowercase() }
            .filter { it !in STOP_WORDS }
            .distinct()
            .take(4)
            .toList()

        if (q.endsWith("?")) {
            return buildString {
                appendLine("Good question. In demo mode I can't look anything up — but here is how I'd work it.")
                appendLine()
                if (focus.isNotEmpty()) appendLine("You're asking about ${focus.joinToString(", ")}.")
                appendLine("1. Write down what you already know, so the assumptions are visible.")
                if (focus.isNotEmpty()) {
                    appendLine("2. Save the parts about ${focus.first()} that matter to memory — they follow you into later conversations.")
                } else {
                    appendLine("2. Save the facts worth keeping to memory.")
                }
                appendLine("3. Turn the open part into one task with a single next action.")
                append(note.trimStart())
            }
        }

        return buildString {
            appendLine("Got it. Here's what I'd do with that:")
            appendLine()
            if (focus.isNotEmpty()) appendLine("- The thread that matters is ${focus.joinToString(", ")}.")
            appendLine("- Keep your wording first, then tighten it once.")
            appendLine("- If it needs action, put it on the task list with one owner and one date.")
            appendLine()
            append("Say \"summarise that\", \"pull out the actions\", or switch on Agent mode and I'll plan it.$note")
        }
    }

    private companion object {
        val STOP_WORDS = setOf(
            "that", "this", "with", "have", "what", "your", "about", "would", "could",
            "should", "there", "their", "them", "then", "from", "into", "just", "like",
            "make", "need", "want", "know", "think", "tell", "give", "some", "when",
            "where", "which", "while", "does", "doing", "done", "help", "please",
        )
    }
}

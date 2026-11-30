package com.veronica.app.device

import java.util.Calendar

/**
 * Things this device can actually do, recognised from plain language.
 *
 * The parser is deterministic on purpose: a device action must not depend on a
 * cloud model being reachable. Anything it cannot recognise falls through to the
 * normal chat path.
 */
sealed interface DeviceCommand {
    data class Timer(val seconds: Int, val label: String) : DeviceCommand

    data class Alarm(
        val hour: Int,
        val minute: Int,
        val label: String,
        val days: List<Int> = emptyList(),
    ) : DeviceCommand

    data class DraftMessage(
        val channel: Channel,
        val recipient: String?,
        val body: String,
    ) : DeviceCommand {
        enum class Channel { WHATSAPP, SMS }
    }

    data class SummariseNotifications(val limit: Int) : DeviceCommand

    data class LeaveBy(val hour: Int, val minute: Int, val travelMinutes: Int) : DeviceCommand
}

object DeviceCommandParser {

    private val timeRx = Regex("""\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b""", RegexOption.IGNORE_CASE)
    private val durationRx = Regex(
        """\b(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b""",
        RegexOption.IGNORE_CASE,
    )
    private val weekdayRx = Regex(
        """\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b""",
        RegexOption.IGNORE_CASE,
    )
    private val quotedRx = Regex("""["“']([\s\S]{2,300})["”']""")
    private val sayingRx = Regex(
        """(?:saying|that says|say)\s*[:,]?\s*["“']?(.+?)["”']?\s*$""",
        RegexOption.IGNORE_CASE,
    )

    private val weekdays = mapOf(
        "sunday" to Calendar.SUNDAY,
        "monday" to Calendar.MONDAY,
        "tuesday" to Calendar.TUESDAY,
        "wednesday" to Calendar.WEDNESDAY,
        "thursday" to Calendar.THURSDAY,
        "friday" to Calendar.FRIDAY,
        "saturday" to Calendar.SATURDAY,
    )

    fun parse(raw: String): DeviceCommand? {
        val text = raw.trim()
        if (text.isEmpty()) return null
        val lower = text.lowercase()

        // Leave-by maths: also contains a clock time, so it must be checked first.
        val planning = lower.contains("meeting") || lower.contains("appointment") || lower.contains("event")
        val travel = lower.contains("journey") || lower.contains("takes") || lower.contains("travel") || lower.contains("commute")
        if (planning && travel) {
            val minutes = durationMinutes(text)
            val time = timeFor(text)
            if (minutes != null && time != null) {
                return DeviceCommand.LeaveBy(time.first, time.second, minutes)
            }
        }

        if (lower.contains("timer")) {
            timerSeconds(text)?.let { return DeviceCommand.Timer(it, "Veronica timer") }
        }

        if (lower.contains("notification")) {
            val digits = Regex("""\blast\s+(\d+)""").find(lower)?.groupValues?.get(1)?.toIntOrNull()
            val words = Regex("""\blast\s+([a-z]+)""").find(lower)?.groupValues?.get(1)?.let {
                mapOf(
                    "one" to 1, "two" to 2, "three" to 3, "four" to 4, "five" to 5,
                    "six" to 6, "seven" to 7, "eight" to 8, "nine" to 9, "ten" to 10,
                )[it]
            }
            return DeviceCommand.SummariseNotifications((digits ?: words ?: 5).coerceIn(1, 10))
        }

        val speaksMessage = lower.contains("whatsapp") || lower.contains("message") ||
            lower.contains("text") || lower.contains("sms")
        if (speaksMessage) {
            val body = quotedRx.find(text)?.groupValues?.get(1)?.trim()
                ?: sayingRx.find(text)?.groupValues?.get(1)?.trim()
            if (!body.isNullOrBlank()) {
                val channel = if (lower.contains("whatsapp")) {
                    DeviceCommand.DraftMessage.Channel.WHATSAPP
                } else {
                    DeviceCommand.DraftMessage.Channel.SMS
                }
                return DeviceCommand.DraftMessage(channel, recipientFor(text), body)
            }
        }

        val reminds = lower.contains("remind") || lower.contains("alarm") || lower.contains("wake")
        if (reminds) {
            val days = daysFor(lower)
            val time = timeFor(text)
            if (time == null && days.isEmpty()) return null
            return DeviceCommand.Alarm(
                hour = time?.first ?: 9,
                minute = time?.second ?: 0,
                label = labelFor(text),
                days = days,
            )
        }

        return null
    }

    internal fun timeFor(text: String): Pair<Int, Int>? {
        val match = timeRx.find(text) ?: return null
        var hour = match.groupValues[1].toIntOrNull() ?: return null
        val minute = match.groupValues[2].toIntOrNull() ?: 0
        when (match.groupValues[3].lowercase()) {
            "pm" -> if (hour < 12) hour += 12
            "am" -> if (hour == 12) hour = 0
        }
        if (hour !in 0..23 || minute !in 0..59) return null
        return hour to minute
    }

    internal fun timerSeconds(text: String): Int? {
        val match = durationRx.find(text) ?: return null
        val value = match.groupValues[1].toIntOrNull() ?: return null
        return when {
            match.groupValues[2].lowercase().startsWith("h") -> value * 3600
            match.groupValues[2].lowercase().startsWith("s") -> value
            else -> value * 60
        }
    }

    internal fun durationMinutes(text: String): Int? {
        val match = durationRx.find(text) ?: return null
        val value = match.groupValues[1].toIntOrNull() ?: return null
        return when {
            match.groupValues[2].lowercase().startsWith("h") -> value * 60
            match.groupValues[2].lowercase().startsWith("s") -> 1
            else -> value
        }
    }

    internal fun daysFor(lower: String): List<Int> =
        weekdayRx.findAll(lower).mapNotNull { weekdays[it.value.lowercase()] }.distinct().toList()

    internal fun recipientFor(text: String): String? =
        Regex("""\bto\s+([A-Z][a-zA-Z'’-]{1,30})""").find(text)?.groupValues?.get(1)

    internal fun labelFor(text: String): String {
        var value = text
        value = value.replace(
            Regex("""(?i)\b(schedule|create|set|add|make)\b\s*(a|an)?\s*(reminder|alarm)?\s*:?"""),
            " ",
        )
        value = value.replace(Regex("""(?i)\bremind\s+me\b"""), " ")
        value = value.replace(Regex("""(?i)\b(every|on|for)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b"""), " ")
        value = value.replace(Regex("""(?i)\b(today|tomorrow|tonight)\b"""), " ")
        value = value.replace(Regex("""(?i)\bat\s+\d{1,2}(:\d{2})?\s*(am|pm)\b"""), " ")
        value = value.replace(Regex("""(?i)^\s*to\s+"""), " ")
        value = value.replace(Regex("""\s+"""), " ").trim(' ', ':', '-', ',', '.', '"', '\'')
        return value.ifBlank { "Reminder" }.replaceFirstChar { it.uppercase() }
    }
}

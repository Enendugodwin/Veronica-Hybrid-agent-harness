package com.veronica.app.device

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import com.veronica.app.notifications.NotificationLog
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Executes a [DeviceCommand] with platform intents.
 *
 * Every action is something the device itself supports. When the ideal app is
 * missing (WhatsApp on this build), the closest installed channel is used and the
 * reply says so — never a silent no-op.
 */
object DeviceActions {

    fun execute(context: Context, command: DeviceCommand): String = when (command) {
        is DeviceCommand.Timer -> setTimer(context, command)
        is DeviceCommand.Alarm -> setAlarm(context, command)
        is DeviceCommand.DraftMessage -> draftMessage(context, command)
        is DeviceCommand.SummariseNotifications -> summariseNotifications(context, command)
        is DeviceCommand.LeaveBy -> leaveBy(command)
    }

    private fun setTimer(context: Context, command: DeviceCommand.Timer): String {
        val intent = Intent(AlarmClock.ACTION_SET_TIMER)
            .putExtra(AlarmClock.EXTRA_LENGTH, command.seconds)
            .putExtra(AlarmClock.EXTRA_MESSAGE, command.label)
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val started = runCatching { context.startActivity(intent) }.isSuccess
        return if (started) {
            "Timer running for ${durationLabel(command.seconds)}."
        } else {
            "This device has no clock app that accepts timers."
        }
    }

    private fun setAlarm(context: Context, command: DeviceCommand.Alarm): String {
        val intent = Intent(AlarmClock.ACTION_SET_ALARM)
            .putExtra(AlarmClock.EXTRA_HOUR, command.hour)
            .putExtra(AlarmClock.EXTRA_MINUTES, command.minute)
            .putExtra(AlarmClock.EXTRA_MESSAGE, command.label)
            .putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (command.days.isNotEmpty()) {
            intent.putExtra(AlarmClock.EXTRA_DAYS, command.days.toIntArray())
        }
        val started = runCatching { context.startActivity(intent) }.isSuccess
        if (!started) return "This device has no clock app that accepts alarms."

        val clock = clockLabel(command.hour, command.minute)
        val repeat = if (command.days.isEmpty()) {
            nextOccurrence(command.hour, command.minute)
        } else {
            command.days.map(::dayName).joinToString(", ")
        }
        return "Reminder set for $clock ($repeat): ${command.label}."
    }

    private fun draftMessage(context: Context, command: DeviceCommand.DraftMessage): String {
        val recipient = command.recipient
        val whatsapp = isInstalled(context, "com.whatsapp")

        if (command.channel == DeviceCommand.DraftMessage.Channel.WHATSAPP && whatsapp) {
            val intent = Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .setPackage("com.whatsapp")
                .putExtra(Intent.EXTRA_TEXT, command.body)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val started = runCatching { context.startActivity(intent) }.isSuccess
            if (started) {
                val who = recipient?.let { "Pick $it in WhatsApp." } ?: "Pick a chat in WhatsApp."
                return "WhatsApp is open with the draft: \"${command.body}\" $who"
            }
        }

        // WhatsApp absent (or it refused): use the SMS composer, body pre-filled.
        val sms = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))
            .putExtra("sms_body", command.body)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val smsStarted = runCatching { context.startActivity(sms) }.isSuccess
        val why = if (command.channel == DeviceCommand.DraftMessage.Channel.WHATSAPP && !whatsapp) {
            "WhatsApp is not installed on this device, so I opened Messages instead."
        } else {
            "I opened your message app."
        }
        return if (smsStarted) {
            "$why Draft: \"${command.body}\"" + (recipient?.let { " Choose $it as the recipient." } ?: "")
        } else {
            "There is no messaging app installed to draft into."
        }
    }

    private fun summariseNotifications(
        context: Context,
        command: DeviceCommand.SummariseNotifications,
    ): String {
        val enabled = NotificationManagerCompat.getEnabledListenerPackages(context)
            .contains(context.packageName)
        if (!enabled) {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            runCatching { context.startActivity(intent) }
            return "I need notification access first. I opened the setting — turn on Veronica, then ask again."
        }

        val rows = NotificationLog.recent(context, command.limit)
        if (rows.isEmpty()) {
            return "No notifications have arrived while I had access. Ask again after some come in."
        }
        val lines = rows.joinToString("\n") { "• ${it.app}: ${it.title.ifBlank { it.text }}" }
        return "Your last ${rows.size} notifications:\n$lines"
    }

    private fun leaveBy(command: DeviceCommand.LeaveBy): String {
        val total = command.hour * 60 + command.minute - command.travelMinutes
        val normalised = ((total % 1440) + 1440) % 1440
        val hour = normalised / 60
        val minute = normalised % 60
        val clock = clockLabel(hour, minute)
        val note = if (total < 0) " (the day before)" else ""
        return "Leave by $clock$note — ${command.travelMinutes} minutes before ${clockLabel(command.hour, command.minute)}."
    }

    private fun isInstalled(context: Context, pkg: String): Boolean =
        runCatching { context.packageManager.getPackageInfo(pkg, 0) }.isSuccess

    private fun durationLabel(seconds: Int): String = when {
        seconds % 3600 == 0 -> "${seconds / 3600} hour${if (seconds == 3600) "" else "s"}"
        seconds % 60 == 0 -> "${seconds / 60} minute${if (seconds == 60) "" else "s"}"
        else -> "$seconds seconds"
    }

    private fun clockLabel(hour: Int, minute: Int): String {
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
        }
        return SimpleDateFormat("h:mm a", Locale.getDefault()).format(cal.time)
    }

    private fun nextOccurrence(hour: Int, minute: Int): String {
        val now = Calendar.getInstance()
        val target = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val today = target.after(now)
        val label = if (today) "today" else "tomorrow"
        return label
    }

    private fun dayName(day: Int): String = when (day) {
        Calendar.MONDAY -> "Monday"
        Calendar.TUESDAY -> "Tuesday"
        Calendar.WEDNESDAY -> "Wednesday"
        Calendar.THURSDAY -> "Thursday"
        Calendar.FRIDAY -> "Friday"
        Calendar.SATURDAY -> "Saturday"
        else -> "Sunday"
    }
}

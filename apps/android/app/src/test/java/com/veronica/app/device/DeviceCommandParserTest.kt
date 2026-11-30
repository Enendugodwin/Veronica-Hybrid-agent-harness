package com.veronica.app.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar

/** The five demo sentences, pinned so a parser tweak cannot silently break them. */
class DeviceCommandParserTest {

    @Test
    fun timerIsParsed() {
        val command = DeviceCommandParser.parse("Create a timer for 10 mins")
        assertEquals(DeviceCommand.Timer(600, "Veronica timer"), command)
    }

    @Test
    fun oneOffReminderKeepsLabelAndTime() {
        val command = DeviceCommandParser.parse(
            "Schedule a reminder: Call Bob tomorrow at 5 PM",
        ) as DeviceCommand.Alarm
        assertEquals(17, command.hour)
        assertEquals(0, command.minute)
        assertEquals("Call Bob", command.label)
        assertTrue(command.days.isEmpty())
    }

    @Test
    fun weeklyReminderRepeatsOnMonday() {
        val command = DeviceCommandParser.parse(
            "Remind me every Monday to review my tasks",
        ) as DeviceCommand.Alarm
        assertEquals(listOf(Calendar.MONDAY), command.days)
        assertEquals(9, command.hour)
        assertEquals("Review my tasks", command.label)
    }

    @Test
    fun messageDraftExtractsRecipientAndBody() {
        val command = DeviceCommandParser.parse(
            "Open WhatsApp and draft a message to David saying, 'I'll be late.'",
        ) as DeviceCommand.DraftMessage
        assertEquals(DeviceCommand.DraftMessage.Channel.WHATSAPP, command.channel)
        assertEquals("David", command.recipient)
        assertEquals("I'll be late.", command.body)
    }

    @Test
    fun leaveBySubtractsTravelTime() {
        val command = DeviceCommandParser.parse(
            "I have a meeting at 3 PM, and the journey takes 45 minutes. What time should I leave?",
        ) as DeviceCommand.LeaveBy
        assertEquals(15, command.hour)
        assertEquals(0, command.minute)
        assertEquals(45, command.travelMinutes)
    }

    @Test
    fun notificationsAreBounded() {
        val command = DeviceCommandParser.parse(
            "Summarize my last five notifications.",
        ) as DeviceCommand.SummariseNotifications
        assertEquals(5, command.limit)
    }

    @Test
    fun ordinaryChatFallsThrough() {
        assertEquals(null, DeviceCommandParser.parse("Explain hybrid inference in one sentence."))
    }
}

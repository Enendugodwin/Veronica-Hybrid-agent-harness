package com.veronica.app.notifications

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class LoggedNotification(
    val app: String,
    val title: String,
    val text: String,
    val at: Long,
)

/**
 * A small, bounded record of what actually arrived on this phone.
 *
 * Only readable while the user has granted notification access; nothing leaves
 * the device until it is used in a reply.
 */
object NotificationLog {
    private const val PREFS = "veronica_notifications"
    private const val KEY = "recent"
    private const val MAX = 20

    @Synchronized
    fun record(context: Context, app: String, title: String, text: String) {
        if (title.isBlank() && text.isBlank()) return
        val rows = read(context).toMutableList()
        rows.add(0, LoggedNotification(app, title, text, System.currentTimeMillis()))
        val array = JSONArray()
        rows.take(MAX).forEach { row ->
            array.put(
                JSONObject().apply {
                    put("app", row.app)
                    put("title", row.title)
                    put("text", row.text)
                    put("at", row.at)
                },
            )
        }
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY, array.toString())
            .apply()
    }

    fun recent(context: Context, limit: Int): List<LoggedNotification> =
        read(context).take(limit.coerceAtLeast(1))

    private fun read(context: Context): List<LoggedNotification> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, null) ?: return emptyList()
        return runCatching {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val obj = array.optJSONObject(index) ?: return@mapNotNull null
                LoggedNotification(
                    app = obj.optString("app"),
                    title = obj.optString("title"),
                    text = obj.optString("text"),
                    at = obj.optLong("at"),
                )
            }
        }.getOrDefault(emptyList())
    }
}

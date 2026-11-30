package com.veronica.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.veronica.app.VeronicaViewModel
import com.veronica.app.domain.DeviceRecord
import com.veronica.app.ui.components.Dot
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500

private const val LIVE_WINDOW_MS = 2 * 60 * 1000L

@Composable
fun DevicesScreen(vm: VeronicaViewModel) {
    val devices by vm.devices.collectAsStateWithLifecycle()
    val now = System.currentTimeMillis()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column {
                Text("Devices", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Every signed-in client registers here. Any of them can pick up a task.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
            }
        }

        if (devices.isEmpty()) {
            item {
                VCard(container = Ink800) {
                    Text("No devices registered yet.", style = MaterialTheme.typography.bodyMedium, color = Mist300)
                }
            }
        }

        items(devices, key = { it.id }) { device ->
            DeviceCard(device, isThis = device.id == vm.deviceId, live = now - device.lastActiveAt < LIVE_WINDOW_MS)
        }

        item {
            VCard(container = Ink800) {
                Text("How handoff works", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text(
                    "Start a task in the browser. Its plan, step status and results are written to the shared task document, not just the chat. This app subscribes to the same document, so it sees the active step and can continue it — with the same approval gates.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
            }
        }
    }
}

@Composable
private fun DeviceCard(device: DeviceRecord, isThis: Boolean, live: Boolean) {
    VCard {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Dot(if (live) LimeSignal else Mist500)
            Spacer(Modifier.width(8.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(device.name, style = MaterialTheme.typography.titleMedium, maxLines = 1)
                Text(
                    "${device.platform} · ${device.environment}",
                    style = MaterialTheme.typography.labelSmall,
                    color = Mist500,
                    fontSize = 9.sp,
                    maxLines = 2,
                )
            }
            if (isThis) Pill("this device", Tone.Violet)
        }

        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Capability("on-device", device.capabilities.onDeviceAI)
            Capability("camera", device.capabilities.camera)
            Capability("mic", device.capabilities.microphone)
            Capability("offline", device.capabilities.offlineQueue)
        }

        Spacer(Modifier.height(8.dp))
        Text(
            if (live) "live now" else "last active ${minutesAgo(device.lastActiveAt)}",
            style = MaterialTheme.typography.labelSmall,
            color = Mist500,
            fontSize = 9.sp,
        )
    }
}

@Composable
private fun Capability(label: String, available: Boolean) {
    Pill(label, if (available) Tone.Ok else Tone.Neutral)
}

private fun minutesAgo(ts: Long): String {
    val diff = System.currentTimeMillis() - ts
    val mins = diff / 60_000
    return when {
        mins < 1 -> "just now"
        mins < 60 -> "${mins}m ago"
        else -> "${mins / 60}h ago"
    }
}

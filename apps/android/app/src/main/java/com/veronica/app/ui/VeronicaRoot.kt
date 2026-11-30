package com.veronica.app.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.veronica.app.VeronicaViewModel
import com.veronica.app.ui.components.Dot
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.screens.AssistantScreen
import com.veronica.app.ui.screens.DevicesScreen
import com.veronica.app.ui.screens.MemoryScreen
import com.veronica.app.ui.screens.SettingsScreen
import com.veronica.app.ui.screens.SignInScreen
import com.veronica.app.ui.screens.TasksScreen
import com.veronica.app.ui.theme.Ink900
import com.veronica.app.ui.theme.Ink950
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.VioletGlow

private data class Tab(val label: String, val icon: ImageVector)

private val tabs = listOf(
    Tab("Assistant", Icons.Filled.Send),
    Tab("Tasks", Icons.Filled.Check),
    Tab("Memory", Icons.Filled.Star),
    Tab("Devices", Icons.Filled.Phone),
    Tab("Settings", Icons.Filled.Settings),
)

@Composable
fun VeronicaRoot(vm: VeronicaViewModel = viewModel()) {
    val signedIn by vm.signedIn.collectAsStateWithLifecycle()
    if (!signedIn) {
        SignInScreen(vm)
        return
    }

    var selected by rememberSaveable { mutableIntStateOf(0) }
    val availability by vm.availability.collectAsStateWithLifecycle()

    val inferenceTone = when {
        availability.onDevice.simulated -> Tone.Violet
        availability.onDevice.available -> Tone.Ok
        availability.cloud.available -> Tone.Warn
        else -> Tone.Danger
    }
    val inferenceLabel = when {
        availability.onDevice.simulated -> "Simulated local"
        availability.onDevice.available -> "On-device"
        availability.cloud.available -> "Cloud only"
        else -> "Offline"
    }

    Scaffold(
        containerColor = Ink950,
        topBar = {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 20.dp, end = 16.dp, top = 44.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        tabs[selected].label,
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Dot(if (vm.isDemo) VioletGlow else LimeSignal)
                        Text(
                            "  ${vm.repository.kind} · ${vm.deviceId.take(12)}",
                            style = MaterialTheme.typography.labelSmall,
                            color = Mist500,
                            fontSize = 10.sp,
                        )
                    }
                }
                Pill(inferenceLabel, inferenceTone)
            }
        },
        bottomBar = {
            NavigationBar(containerColor = Ink900) {
                tabs.forEachIndexed { index, tab ->
                    NavigationBarItem(
                        selected = selected == index,
                        onClick = { selected = index },
                        icon = { Icon(tab.icon, contentDescription = tab.label) },
                        label = { Text(tab.label, fontSize = 10.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = VioletGlow,
                            selectedTextColor = VioletGlow,
                            unselectedIconColor = Mist500,
                            unselectedTextColor = Mist500,
                            indicatorColor = Ink900,
                        ),
                    )
                }
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize(),
        ) {
            when (selected) {
                0 -> AssistantScreen(vm)
                1 -> TasksScreen(vm)
                2 -> MemoryScreen(vm)
                3 -> DevicesScreen(vm)
                else -> SettingsScreen(vm)
            }
        }
    }
}

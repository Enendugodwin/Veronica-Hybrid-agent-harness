package com.veronica.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.selection.selectable
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.veronica.app.BuildConfig
import com.veronica.app.VeronicaViewModel
import com.veronica.app.domain.InferenceMode
import com.veronica.app.ui.components.Divider
import com.veronica.app.ui.components.KeyValueRow
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.RoseDanger
import com.veronica.app.ui.theme.VioletGlow

@Composable
fun SettingsScreen(vm: VeronicaViewModel) {
    val prefs by vm.prefs.collectAsStateWithLifecycle()
    val privacy by vm.privacy.collectAsStateWithLifecycle()
    val availability by vm.availability.collectAsStateWithLifecycle()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            VCard {
                Text("Inference", style = MaterialTheme.typography.titleMedium)
                Text(
                    "How Veronica chooses between Gemini Nano and cloud Gemini.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
                Spacer(Modifier.height(8.dp))
                InferenceMode.entries.forEach { mode ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .selectable(
                                selected = prefs.defaultMode == mode && !privacy.localOnlyMode,
                                enabled = !privacy.localOnlyMode,
                                onClick = { vm.updatePreferences { it.copy(defaultMode = mode) } },
                            )
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(
                            selected = prefs.defaultMode == mode && !privacy.localOnlyMode,
                            onClick = { vm.updatePreferences { it.copy(defaultMode = mode) } },
                            enabled = !privacy.localOnlyMode,
                            colors = RadioButtonDefaults.colors(selectedColor = VioletGlow),
                        )
                        Text(modeLabel(mode), style = MaterialTheme.typography.bodyMedium, color = Mist300)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Divider()
                Spacer(Modifier.height(6.dp))
                KeyValueRow("Cloud model", prefs.cloudModel)
                KeyValueRow("Provider", vm.repository.kind)
            }
        }

        item {
            VCard {
                Text("Privacy", style = MaterialTheme.typography.titleMedium)
                Text(
                    "These are promises, not suggestions — the router enforces them.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
                Spacer(Modifier.height(10.dp))

                ToggleRow(
                    title = "Local-only mode",
                    hint = "Forces on-device inference. Requests that need the cloud are refused, not sent.",
                    checked = privacy.localOnlyMode,
                ) { vm.updatePrivacy { p -> p.copy(localOnlyMode = it) } }

                ToggleRow(
                    title = "Approve memory writes",
                    hint = "Ask before an agent saves anything to long-term memory.",
                    checked = privacy.requireMemoryApproval,
                ) { vm.updatePrivacy { p -> p.copy(requireMemoryApproval = it) } }

                ToggleRow(
                    title = "Approve network steps",
                    hint = "Every agent step that leaves the device must be approved first.",
                    checked = privacy.requireNetworkApproval,
                ) { vm.updatePrivacy { p -> p.copy(requireNetworkApproval = it) } }
            }
        }

        item {
            VCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("On-device model", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                    Pill(
                        availability.onDevice.label,
                        when {
                            availability.onDevice.simulated -> Tone.Violet
                            availability.onDevice.available -> Tone.Ok
                            else -> Tone.Warn
                        },
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    availability.onDevice.detail,
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
                if (availability.onDevice.downloadRequired) {
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { vm.prepareOnDevice() },
                        colors = ButtonDefaults.buttonColors(containerColor = VioletGlow),
                    ) { Text("Download model", color = Ink800) }
                }
                Spacer(Modifier.height(6.dp))
                Divider()
                Spacer(Modifier.height(6.dp))
                KeyValueRow("Cloud", availability.cloud.label)
                KeyValueRow("Runtime", "v${BuildConfig.VERSION_NAME} · API ${android.os.Build.VERSION.SDK_INT}")
            }
        }

        item {
            VCard {
                Text("Account", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text(
                    vm.auth.displayName + (vm.auth.email?.let { " · $it" } ?: ""),
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
                Spacer(Modifier.height(8.dp))
                TextButton(onClick = { vm.signOut() }) {
                    Text("Sign out", color = RoseDanger)
                }
            }
        }

        item {
            VCard(container = Ink800) {
                Text(
                    "Veronica keeps one memory and one task list across Android and the web. Inference runs on-device where it can and in the cloud where it must — and always says which.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist500,
                    fontSize = 12.sp,
                )
            }
        }
    }
}

@Composable
private fun ToggleRow(title: String, hint: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium, color = Mist300)
            Text(hint, style = MaterialTheme.typography.bodyMedium, color = Mist500, fontSize = 11.sp)
        }
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = LimeSignal),
        )
    }
}

private fun modeLabel(mode: InferenceMode): String = when (mode) {
    InferenceMode.PREFER_ON_DEVICE -> "Prefer on-device"
    InferenceMode.ONLY_ON_DEVICE -> "On-device only"
    InferenceMode.PREFER_IN_CLOUD -> "Prefer cloud"
    InferenceMode.ONLY_IN_CLOUD -> "Cloud only"
}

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.veronica.app.VeronicaViewModel
import com.veronica.app.domain.PlanStep
import com.veronica.app.domain.StepStatus
import com.veronica.app.domain.TaskStatus
import com.veronica.app.domain.VeronicaTask
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.ProgressTrack
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.AmberWarn
import com.veronica.app.ui.theme.CyanSignal
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.Ink900
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.RoseDanger
import com.veronica.app.ui.theme.VioletGlow

@Composable
fun TasksScreen(vm: VeronicaViewModel) {
    val tasks by vm.tasks.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    var goal by remember { mutableStateOf("") }

    val active = tasks.filter {
        it.status in listOf(TaskStatus.PLANNING, TaskStatus.RUNNING, TaskStatus.AWAITING_APPROVAL, TaskStatus.PAUSED)
    }
    val finished = tasks - active.toSet()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            VCard {
                Text("Give Veronica a goal", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(4.dp))
                Text(
                    "She plans, checks permissions, runs tools, then verifies.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = goal,
                    onValueChange = { goal = it },
                    placeholder = { Text("e.g. Research post-quantum TLS and save the findings", fontSize = 13.sp, color = Mist500) },
                    modifier = Modifier.fillMaxWidth(),
                    maxLines = 3,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = VioletGlow.copy(alpha = 0.6f),
                        unfocusedBorderColor = Ink800,
                        focusedTextColor = MaterialTheme.colorScheme.onBackground,
                        unfocusedTextColor = MaterialTheme.colorScheme.onBackground,
                    ),
                )
                Spacer(Modifier.height(10.dp))
                Button(
                    onClick = {
                        val text = goal.trim()
                        if (text.isNotEmpty()) {
                            vm.runGoal(text)
                            goal = ""
                        }
                    },
                    enabled = !busy && goal.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(containerColor = VioletGlow),
                ) {
                    Text("Plan & run", color = Ink900, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Active", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.width(8.dp))
                Pill("${active.size}", if (active.isEmpty()) Tone.Neutral else Tone.Violet)
            }
        }

        if (active.isEmpty()) {
            item {
                VCard(container = Ink800) {
                    Text("No active tasks", style = MaterialTheme.typography.bodyMedium, color = Mist300)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Tasks carry their plan and step state, so you can start one here and finish it in the browser.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Mist500,
                        fontSize = 12.sp,
                    )
                }
            }
        } else {
            items(active, key = { it.id }) { task -> TaskCard(task, vm) }
        }

        if (finished.isNotEmpty()) {
            item {
                Spacer(Modifier.height(4.dp))
                Text("History", style = MaterialTheme.typography.titleMedium)
            }
            items(finished.take(12), key = { it.id }) { task -> TaskCard(task, vm) }
        }
    }
}

@Composable
private fun TaskCard(task: VeronicaTask, vm: VeronicaViewModel) {
    val awaiting = task.steps.firstOrNull { it.status == StepStatus.AWAITING_APPROVAL }
    VCard {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
                Text(task.title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
                Text(
                    "${task.agent.wire} agent · ${task.steps.count { it.status == StepStatus.DONE }}/${task.steps.size} steps",
                    style = MaterialTheme.typography.labelSmall,
                    color = Mist500,
                    fontSize = 10.sp,
                )
            }
            Pill(task.status.wire.replace('_', ' '), statusTone(task.status))
        }

        Spacer(Modifier.height(10.dp))
        ProgressTrack(task.progressPercent)

        Spacer(Modifier.height(10.dp))
        task.steps.forEach { step -> StepRow(step) }

        if (task.result != null) {
            Spacer(Modifier.height(8.dp))
            Text(
                task.result!!,
                style = MaterialTheme.typography.bodyMedium,
                color = Mist300,
                maxLines = 4,
            )
        }

        if (awaiting != null) {
            Spacer(Modifier.height(10.dp))
            Column(modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp)) {
                Text(
                    "Waiting for approval: ${awaiting.title}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = AmberWarn,
                    fontSize = 12.sp,
                )
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { vm.approveStep(task.id, awaiting.id) },
                        colors = ButtonDefaults.buttonColors(containerColor = VioletGlow),
                    ) { Text("Approve", color = Ink900) }
                    TextButton(onClick = { vm.skipStep(task.id, awaiting.id) }) {
                        Text("Skip", color = Mist400)
                    }
                }
            }
        }

        if (task.status in listOf(TaskStatus.RUNNING, TaskStatus.PLANNING, TaskStatus.AWAITING_APPROVAL)) {
            Spacer(Modifier.height(6.dp))
            TextButton(onClick = { vm.cancelTask(task.id) }) {
                Text("Cancel task", color = RoseDanger, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun StepRow(step: PlanStep) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Text(
            when (step.status) {
                StepStatus.DONE -> "✓"
                StepStatus.FAILED -> "✕"
                StepStatus.RUNNING -> "•"
                StepStatus.AWAITING_APPROVAL -> "!"
                StepStatus.SKIPPED -> "–"
                StepStatus.PENDING -> "${step.index + 1}"
            },
            style = MaterialTheme.typography.labelSmall,
            color = when (step.status) {
                StepStatus.DONE -> LimeSignal
                StepStatus.FAILED -> RoseDanger
                StepStatus.RUNNING -> VioletGlow
                StepStatus.AWAITING_APPROVAL -> AmberWarn
                else -> Mist500
            },
            modifier = Modifier.width(20.dp),
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                step.title,
                style = MaterialTheme.typography.bodyMedium,
                color = if (step.status == StepStatus.FAILED) RoseDanger else Mist300,
            )
            Text(
                "${step.tool?.wire ?: "reasoning"} · ${step.status.wire.replace('_', ' ')}",
                style = MaterialTheme.typography.labelSmall,
                color = Mist500,
                fontSize = 9.sp,
            )
            if (step.error != null) {
                Text(step.error!!, style = MaterialTheme.typography.bodyMedium, color = RoseDanger, fontSize = 11.sp)
            }
        }
    }
}

private fun statusTone(status: TaskStatus): Tone = when (status) {
    TaskStatus.COMPLETED -> Tone.Ok
    TaskStatus.FAILED -> Tone.Danger
    TaskStatus.AWAITING_APPROVAL, TaskStatus.PAUSED -> Tone.Warn
    TaskStatus.RUNNING -> Tone.Violet
    TaskStatus.PLANNING -> Tone.Cyan
    else -> Tone.Neutral
}

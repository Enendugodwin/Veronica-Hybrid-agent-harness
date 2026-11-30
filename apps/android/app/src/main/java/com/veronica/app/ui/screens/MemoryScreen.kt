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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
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
import com.veronica.app.domain.MemoryCategory
import com.veronica.app.domain.Sensitivity
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.Ink900
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.RoseDanger
import com.veronica.app.ui.theme.VioletGlow

@Composable
fun MemoryScreen(vm: VeronicaViewModel) {
    val memories by vm.memories.collectAsStateWithLifecycle()
    var showDialog by remember { mutableStateOf(false) }
    var filter by remember { mutableStateOf<MemoryCategory?>(null) }

    val rows = memories.filter { filter == null || it.category == filter }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Memory", style = MaterialTheme.typography.titleMedium)
                Text(
                    "You decide what Veronica remembers.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Mist400,
                    fontSize = 12.sp,
                )
            }
            IconButton(
                onClick = { showDialog = true },
                modifier = Modifier
                    .padding(end = 4.dp),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Add memory", tint = VioletGlow)
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            FilterPill("All ${memories.size}", filter == null) { filter = null }
            MemoryCategory.entries.forEach { category ->
                FilterPill(
                    "${category.wire} ${memories.count { it.category == category }}",
                    filter == category,
                ) { filter = category }
            }
        }

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (rows.isEmpty()) {
                item {
                    VCard(container = Ink800) {
                        Text(
                            if (memories.isEmpty()) "Nothing saved yet." else "No matches.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Mist300,
                        )
                    }
                }
            }
            items(rows, key = { it.id }) { memory ->
                VCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(memory.title, style = MaterialTheme.typography.titleMedium, maxLines = 1)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Pill(memory.category.wire, Tone.Violet)
                                if (memory.sensitivity == Sensitivity.PRIVATE) Pill("private", Tone.Ok)
                                if (memory.pinned) Pill("pinned", Tone.Cyan)
                            }
                        }
                        IconButton(onClick = { vm.toggleMemoryPin(memory) }) {
                            Icon(
                                Icons.Filled.Star,
                                contentDescription = "Pin",
                                tint = if (memory.pinned) VioletGlow else Mist500,
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        memory.content,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Mist300,
                        maxLines = 4,
                    )
                    Spacer(Modifier.height(4.dp))
                    Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            memory.tags.joinToString(", "),
                            style = MaterialTheme.typography.labelSmall,
                            color = Mist500,
                            fontSize = 9.sp,
                            modifier = Modifier.weight(1f),
                        )
                        TextButton(onClick = { vm.deleteMemory(memory.id) }) {
                            Text("Delete", color = RoseDanger, fontSize = 11.sp)
                        }
                    }
                }
            }
        }
    }

    if (showDialog) {
        AddMemoryDialog(vm) { showDialog = false }
    }
}

@Composable
private fun FilterPill(label: String, selected: Boolean, onClick: () -> Unit) {
    TextButton(onClick = onClick) {
        Text(
            label,
            fontSize = 11.sp,
            color = if (selected) VioletGlow else Mist500,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
        )
    }
}

@Composable
private fun AddMemoryDialog(vm: VeronicaViewModel, onClose: () -> Unit) {
    var title by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(MemoryCategory.PREFERENCE) }
    var isPrivate by remember { mutableStateOf(false) }
    var pinned by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onClose,
        containerColor = Ink900,
        title = { Text("Add memory", style = MaterialTheme.typography.titleMedium) },
        text = {
            Column {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Title") },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = VioletGlow,
                        unfocusedBorderColor = Ink800,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = content,
                    onValueChange = { content = it },
                    label = { Text("Content") },
                    minLines = 3,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = VioletGlow,
                        unfocusedBorderColor = Ink800,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    MemoryCategory.entries.forEach { entry ->
                        FilterPill(entry.wire, category == entry) { category = entry }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Private", modifier = Modifier.weight(1f), color = Mist300, fontSize = 13.sp)
                    Switch(
                        checked = isPrivate,
                        onCheckedChange = { isPrivate = it },
                        colors = SwitchDefaults.colors(checkedTrackColor = LimeSignal),
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Pin", modifier = Modifier.weight(1f), color = Mist300, fontSize = 13.sp)
                    Switch(
                        checked = pinned,
                        onCheckedChange = { pinned = it },
                        colors = SwitchDefaults.colors(checkedTrackColor = VioletGlow),
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    vm.addMemory(title, content, category, isPrivate, pinned)
                    onClose()
                },
                enabled = title.isNotBlank() && content.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = VioletGlow),
            ) { Text("Save", color = Ink900) }
        },
        dismissButton = {
            TextButton(onClick = onClose) { Text("Cancel", color = Mist400) }
        },
    )
}

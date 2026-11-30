package com.veronica.app.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.veronica.app.VeronicaViewModel
import com.veronica.app.domain.ChatMessage
import com.veronica.app.domain.MessageRole
import com.veronica.app.domain.SourceLabel
import com.veronica.app.ui.components.Pill
import com.veronica.app.ui.components.Tone
import com.veronica.app.ui.components.VCard
import com.veronica.app.ui.theme.AmberWarn
import com.veronica.app.ui.theme.CyanSignal
import com.veronica.app.ui.theme.Ink800
import com.veronica.app.ui.theme.Ink850
import com.veronica.app.ui.theme.Ink900
import com.veronica.app.ui.theme.LimeSignal
import com.veronica.app.ui.theme.Mist300
import com.veronica.app.ui.theme.Mist400
import com.veronica.app.ui.theme.Mist500
import com.veronica.app.ui.theme.RoseDanger
import com.veronica.app.ui.theme.VioletGlow
import com.veronica.app.voice.VoiceController

@Composable
fun AssistantScreen(vm: VeronicaViewModel) {
    val messages by vm.messages.collectAsStateWithLifecycle()
    val busy by vm.busy.collectAsStateWithLifecycle()
    val error by vm.lastError.collectAsStateWithLifecycle()
    val listState = rememberLazyListState()
    var input by remember { mutableStateOf("") }
    var agentMode by remember { mutableStateOf(false) }

    val context = LocalContext.current
    val voice = remember { VoiceController(context.applicationContext) }
    DisposableEffect(Unit) {
        onDispose { voice.shutdown() }
    }

    val listening by voice.listening.collectAsStateWithLifecycle()
    val speaking by voice.speaking.collectAsStateWithLifecycle()
    val partial by voice.partial.collectAsStateWithLifecycle()
    val voiceError by voice.error.collectAsStateWithLifecycle()
    var voiceOn by remember { mutableStateOf(true) }
    var micDenied by remember { mutableStateOf(false) }
    var spokenId by remember { mutableStateOf<String?>(null) }
    val openedAt = remember { System.currentTimeMillis() }

    // Speak each new reply once. History that predates this screen stays quiet.
    val lastAssistant = messages.lastOrNull { it.role == MessageRole.ASSISTANT }
    LaunchedEffect(lastAssistant?.id) {
        val message = lastAssistant ?: return@LaunchedEffect
        if (!voiceOn || spokenId == message.id) return@LaunchedEffect
        spokenId = message.id
        if (message.createdAt >= openedAt) voice.speak(message.text)
    }

    // Live transcript lands in the input as the user speaks.
    LaunchedEffect(partial) {
        if (listening && partial.isNotBlank()) input = partial
    }

    fun beginListening() {
        micDenied = false
        voice.startListening { transcript ->
            val text = transcript.trim()
            if (text.isEmpty()) return@startListening
            input = ""
            if (agentMode) vm.runGoal(text) else vm.send(text)
        }
    }

    val micPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            beginListening()
        } else {
            micDenied = true
        }
    }

    LaunchedEffect(messages.size, busy) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    Column(modifier = Modifier.fillMaxSize().imePadding()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (vm.isDemo) {
                item {
                    VCard(container = Ink850) {
                        Pill("demo mode", Tone.Warn)
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "Inference is simulated locally. Storage is on this device only.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Mist400,
                            fontSize = 12.sp,
                        )
                    }
                }
            }

            if (messages.isEmpty() && !busy) {
                item {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(top = 48.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            "Start with Veronica",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground,
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            if (voice.canListen) {
                                "Tap the mic and just talk, or type. She answers out loud."
                            } else {
                                "Ask a question, or switch on Agent mode to give her a goal she plans and completes."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = Mist400,
                            modifier = Modifier.padding(horizontal = 24.dp),
                        )
                    }
                }
            }

            items(messages.size) { index ->
                MessageBubble(messages[index])
            }

            if (busy) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(14.dp),
                            strokeWidth = 2.dp,
                            color = VioletGlow,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("thinking", style = MaterialTheme.typography.bodyMedium, color = Mist400)
                    }
                }
            }

            if (listening) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        MicGlyph(tint = RoseDanger)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            partial.ifBlank { "listening…" },
                            style = MaterialTheme.typography.bodyMedium,
                            color = RoseDanger,
                        )
                    }
                }
            }

            if (error != null) {
                item {
                    VCard(container = RoseDanger.copy(alpha = 0.1f)) {
                        Text("Could not complete that", color = RoseDanger, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Text(error!!.message, style = MaterialTheme.typography.bodyMedium, color = Mist300)
                        if (error!!.recovery != null) {
                            Spacer(Modifier.height(4.dp))
                            Text(error!!.recovery!!, style = MaterialTheme.typography.bodyMedium, color = Mist400, fontSize = 12.sp)
                        }
                        if (error!!.code != null) {
                            Spacer(Modifier.height(6.dp))
                            Pill(error!!.code!!, Tone.Danger)
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "dismiss",
                            color = VioletGlow,
                            style = MaterialTheme.typography.labelSmall,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                        TextButton(onClick = { vm.clearError() }) {
                            Text("Dismiss", color = VioletGlow)
                        }
                    }
                }
            }
        }

        if (voiceError != null || micDenied) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Ink850)
                    .padding(start = 16.dp, end = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    if (micDenied) "Microphone permission is needed to talk to Veronica." else voiceError.orEmpty(),
                    color = AmberWarn,
                    fontSize = 10.sp,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = {
                    micDenied = false
                    voice.clearError()
                }) {
                    Text("dismiss", color = VioletGlow, fontSize = 10.sp)
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Ink850)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FilterChip(
                selected = agentMode,
                onClick = { agentMode = !agentMode },
                label = { Text("Agent", fontSize = 11.sp) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = VioletGlow.copy(alpha = 0.18f),
                    selectedLabelColor = VioletGlow,
                    labelColor = Mist400,
                ),
            )
            Spacer(Modifier.width(8.dp))
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                modifier = Modifier.weight(1f),
                placeholder = {
                    Text(
                        if (agentMode) "Describe a goal…" else "Ask Veronica…",
                        color = Mist500,
                        fontSize = 13.sp,
                    )
                },
                maxLines = 4,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = VioletGlow.copy(alpha = 0.6f),
                    unfocusedBorderColor = Ink800,
                    focusedTextColor = MaterialTheme.colorScheme.onBackground,
                    unfocusedTextColor = MaterialTheme.colorScheme.onBackground,
                    focusedContainerColor = Ink900,
                    unfocusedContainerColor = Ink900,
                ),
                shape = RoundedCornerShape(14.dp),
            )
            if (voice.canListen) {
                Spacer(Modifier.width(6.dp))
                IconButton(
                    onClick = {
                        if (listening) {
                            voice.stopListening()
                        } else if (
                            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                            PackageManager.PERMISSION_GRANTED
                        ) {
                            beginListening()
                        } else {
                            micPermission.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    },
                    enabled = !busy,
                    modifier = Modifier
                        .size(46.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (listening) RoseDanger.copy(alpha = 0.18f) else Ink900),
                ) {
                    MicGlyph(tint = if (listening) RoseDanger else Mist300)
                }
            }
            Spacer(Modifier.width(6.dp))
            IconButton(
                onClick = {
                    val text = input.trim()
                    if (text.isEmpty() || busy) return@IconButton
                    input = ""
                    if (agentMode) vm.runGoal(text) else vm.send(text)
                },
                enabled = !busy && input.isNotBlank(),
                modifier = Modifier
                    .size(46.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(VioletGlow.copy(alpha = if (busy) 0.3f else 0.9f)),
            ) {
                if (busy) {
                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Ink850)
                } else {
                    Icon(Icons.Filled.Send, contentDescription = "Send", tint = Ink850)
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Ink850)
                .padding(start = 16.dp, end = 8.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = { vm.newConversation() }, modifier = Modifier.size(28.dp)) {
                Icon(Icons.Filled.Add, contentDescription = "New conversation", tint = Mist500, modifier = Modifier.size(16.dp))
            }
            Spacer(Modifier.width(6.dp))
            Text(
                "${messages.size} messages · ${if (agentMode) "agent mode" else "chat"}",
                style = MaterialTheme.typography.labelSmall,
                color = Mist500,
                fontSize = 10.sp,
            )
            Spacer(Modifier.weight(1f))
            if (speaking) {
                TextButton(onClick = { voice.stopSpeaking() }) {
                    Text("stop", color = AmberWarn, fontSize = 10.sp)
                }
            }
            if (voice.canSpeak) {
                TextButton(onClick = {
                    voiceOn = !voiceOn
                    if (!voiceOn) voice.stopSpeaking()
                }) {
                    Text(
                        if (voiceOn) "voice on" else "voice off",
                        color = if (voiceOn) VioletGlow else Mist500,
                        fontSize = 10.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun MicGlyph(tint: Color) {
    Canvas(modifier = Modifier.size(18.dp)) {
        val w = size.width
        val h = size.height
        val stroke = h * 0.09f
        val capsuleW = w * 0.34f
        drawRoundRect(
            color = tint,
            topLeft = Offset((w - capsuleW) / 2f, h * 0.06f),
            size = Size(capsuleW, h * 0.48f),
            cornerRadius = CornerRadius(capsuleW / 2f, capsuleW / 2f),
        )
        drawArc(
            color = tint,
            startAngle = 0f,
            sweepAngle = 180f,
            useCenter = false,
            topLeft = Offset(w * 0.18f, h * 0.18f),
            size = Size(w * 0.64f, h * 0.6f),
            style = Stroke(width = stroke),
        )
        drawLine(tint, Offset(w / 2f, h * 0.78f), Offset(w / 2f, h * 0.94f), strokeWidth = stroke)
    }
}

@Composable
private fun MessageBubble(message: ChatMessage) {
    val isUser = message.role == MessageRole.USER
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth(0.88f)
                .clip(RoundedCornerShape(16.dp))
                .background(if (isUser) Ink800 else Ink900)
                .padding(12.dp),
        ) {
            Text(
                message.text,
                style = MaterialTheme.typography.bodyLarge,
                color = if (isUser) Mist300 else MaterialTheme.colorScheme.onSurface,
            )
            if (!isUser && message.source != SourceLabel.NONE) {
                Spacer(Modifier.height(6.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Pill(
                        if (message.source == SourceLabel.ON_DEVICE) "on-device" else "cloud",
                        if (message.source == SourceLabel.ON_DEVICE) Tone.Ok else Tone.Cyan,
                    )
                    Spacer(Modifier.width(6.dp))
                    Text(
                        message.model ?: "",
                        style = MaterialTheme.typography.labelSmall,
                        color = Mist500,
                        fontSize = 9.sp,
                    )
                }
            }
        }
    }
}

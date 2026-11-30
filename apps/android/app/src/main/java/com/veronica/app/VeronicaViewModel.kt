package com.veronica.app

import android.app.Application
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.veronica.app.agents.AgentEngine
import com.veronica.app.agents.AgentToolContext
import com.veronica.app.agents.Planner
import com.veronica.app.data.DemoAuthGateway
import com.veronica.app.data.ServicesFactory
import com.veronica.app.device.DeviceActions
import com.veronica.app.device.DeviceCommandParser
import com.veronica.app.domain.AiPreferences
import com.veronica.app.domain.ChatMessage
import com.veronica.app.domain.Conversation
import com.veronica.app.domain.DeviceCapabilities
import com.veronica.app.domain.DeviceRecord
import com.veronica.app.domain.InferenceMode
import com.veronica.app.domain.InferenceRouter
import com.veronica.app.domain.MemoryCategory
import com.veronica.app.domain.MemoryRecord
import com.veronica.app.domain.MessageRole
import com.veronica.app.domain.PrivacySettings
import com.veronica.app.domain.Sensitivity
import com.veronica.app.domain.SourceLabel
import com.veronica.app.domain.StepStatus
import com.veronica.app.domain.TaskStatus
import com.veronica.app.domain.TaskType
import com.veronica.app.domain.VeronicaTask
import com.veronica.app.inference.DemoInferenceBackend
import com.veronica.app.inference.EngineConfig
import com.veronica.app.inference.EngineResult
import com.veronica.app.inference.FirebaseInferenceBackend
import com.veronica.app.inference.HybridEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

data class LogEntry(val id: String, val at: Long, val level: String, val message: String)

data class UiError(val message: String, val recovery: String? = null, val code: String? = null)

/**
 * Single coordination point for the Android UI: auth, collections, inference, agents.
 * Screens stay stateless and observe StateFlows.
 */
class VeronicaViewModel(app: Application) : AndroidViewModel(app) {

    private val services = ServicesFactory.get(app)
    val repository = services.repository
    val auth = services.auth
    val deviceId: String = DeviceIdentity.id(app)
    private val online: Boolean get() = isOnline(getApplication())

    private val backend = if (FirebaseBootstrap.active(app)) {
        FirebaseInferenceBackend(services.cloudModel)
    } else {
        DemoInferenceBackend()
    }
    val engine = HybridEngine(backend, EngineConfig(cloudModel = services.cloudModel))
    private val agents = AgentEngine(engine)
    private val approvedSteps = mutableSetOf<String>()

    val availability = engine.availability

    private val _uid = MutableStateFlow<String?>(null)
    val uid: StateFlow<String?> = _uid.asStateFlow()

    private val _activeConversationId = MutableStateFlow<String?>(null)
    val activeConversationId: StateFlow<String?> = _activeConversationId.asStateFlow()

    private val _prefs = MutableStateFlow(AiPreferences())
    val prefs: StateFlow<AiPreferences> = _prefs.asStateFlow()

    private val _privacy = MutableStateFlow(PrivacySettings())
    val privacy: StateFlow<PrivacySettings> = _privacy.asStateFlow()

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _streamText = MutableStateFlow("")
    val streamText: StateFlow<String> = _streamText.asStateFlow()

    private val _lastError = MutableStateFlow<UiError?>(null)
    val lastError: StateFlow<UiError?> = _lastError.asStateFlow()

    private val _log = MutableStateFlow<List<LogEntry>>(emptyList())
    val log: StateFlow<List<LogEntry>> = _log.asStateFlow()

    @OptIn(ExperimentalCoroutinesApi::class)
    val conversations: StateFlow<List<Conversation>> = _uid
        .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repository.conversations(id) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    @OptIn(ExperimentalCoroutinesApi::class)
    val tasks: StateFlow<List<VeronicaTask>> = _uid
        .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repository.tasks(id) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    @OptIn(ExperimentalCoroutinesApi::class)
    val memories: StateFlow<List<MemoryRecord>> = _uid
        .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repository.memories(id) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    @OptIn(ExperimentalCoroutinesApi::class)
    val devices: StateFlow<List<DeviceRecord>> = _uid
        .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repository.devices(id) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    @OptIn(ExperimentalCoroutinesApi::class)
    val messages: StateFlow<List<ChatMessage>> = combine(_uid, _activeConversationId) { id, conv ->
        id to conv
    }.flatMapLatest { (id, conv) ->
        if (id == null || conv == null) flowOf(emptyList()) else repository.messages(id, conv)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val signedIn: StateFlow<Boolean> = _uid.map { it != null }.stateIn(viewModelScope, SharingStarted.Eagerly, false)
    val isDemo: Boolean get() = services.repository.kind == "local"

    init {
        viewModelScope.launch { engine.probe() }
        viewModelScope.launch {
            auth.observeUid().collect { id ->
                _uid.value = id
                if (id != null) {
                    loadSettings(id)
                    registerDevice(id)
                    log("info", "Signed in as ${auth.displayName}")
                } else {
                    _activeConversationId.value = null
                }
            }
        }
        viewModelScope.launch {
            conversations.collect { rows ->
                val current = _activeConversationId.value
                if (rows.isNotEmpty() && (current == null || rows.none { it.id == current })) {
                    _activeConversationId.value = rows.first().id
                }
            }
        }
        viewModelScope.launch {
            while (true) {
                delay(60_000)
                _uid.value?.let { id -> runCatching { repository.touchDevice(id, deviceId, System.currentTimeMillis()) } }
            }
        }
    }

    /* ------------------------------- auth ------------------------------- */

    fun signIn(email: String, password: String, onDone: (String?) -> Unit = {}) {
        viewModelScope.launch {
            runCatching { auth.signIn(email.trim(), password) }
                .onFailure { onDone(it.message ?: "Sign-in failed") }
                .onSuccess { onDone(null) }
        }
    }

    fun signUp(email: String, password: String, name: String, onDone: (String?) -> Unit = {}) {
        viewModelScope.launch {
            runCatching { auth.signUp(email.trim(), password, name) }
                .onFailure { onDone(it.message ?: "Could not create the account") }
                .onSuccess { onDone(null) }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            auth.signOut()
            _activeConversationId.value = null
            _log.value = emptyList()
        }
    }

    /**
     * Leave Firebase behind on this device and restart into the local graph.
     *
     * Used by "Continue in demo mode": the machine is guaranteed to have a working
     * path even when the Firebase project has no sign-in provider enabled yet.
     */
    fun continueInDemo() {
        val context = getApplication<Application>()
        FirebaseBootstrap.requestDemo(context)
        DemoAuthGateway.enter(context)
        ServicesFactory.reset()
        val intent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
        context.startActivity(intent)
    }

    /* ----------------------------- settings ----------------------------- */

    private suspend fun loadSettings(uid: String) {
        repository.loadPreferences(uid)?.let { _prefs.value = it }
        repository.loadPrivacy(uid)?.let { _privacy.value = it }
        syncEngineConfig()
    }

    private fun syncEngineConfig() {
        engine.updateConfig(
            EngineConfig(
                defaultMode = if (_privacy.value.localOnlyMode) InferenceMode.ONLY_ON_DEVICE else _prefs.value.defaultMode,
                localOnlyMode = _privacy.value.localOnlyMode,
                cloudModel = _prefs.value.cloudModel,
            ),
        )
    }

    fun updatePreferences(patch: (AiPreferences) -> AiPreferences) {
        val next = patch(_prefs.value)
        _prefs.value = next
        syncEngineConfig()
        val id = _uid.value ?: return
        viewModelScope.launch(Dispatchers.IO) { repository.savePreferences(id, next) }
    }

    fun updatePrivacy(patch: (PrivacySettings) -> PrivacySettings) {
        val next = patch(_privacy.value)
        _privacy.value = next
        syncEngineConfig()
        val id = _uid.value ?: return
        viewModelScope.launch(Dispatchers.IO) { repository.savePrivacy(id, next) }
        if (next.localOnlyMode) log("warn", "Local-only mode enabled.")
    }

    fun prepareOnDevice() {
        viewModelScope.launch {
            log("info", "Preparing the on-device model…")
            runCatching { engine.prepareOnDevice() }
                .onFailure { log("error", "Model download failed: ${it.message}") }
                .onSuccess { log("ok", "On-device model status refreshed.") }
        }
    }

    /* ------------------------------ device ------------------------------ */

    private suspend fun registerDevice(uid: String) {
        val status = engine.availability.value
        val record = DeviceRecord(
            id = deviceId,
            uid = uid,
            name = DeviceIdentity.friendlyName(),
            platform = "android",
            appVersion = BuildConfig.VERSION_NAME,
            environment = DeviceIdentity.environment(),
            capabilities = DeviceCapabilities(
                onDeviceAI = status.onDevice.available,
                camera = true,
                microphone = true,
                notifications = true,
                offlineQueue = true,
            ),
            lastActiveAt = System.currentTimeMillis(),
            registeredAt = System.currentTimeMillis(),
        )
        runCatching { repository.saveDevice(record) }
            .onSuccess { log("ok", "Registered this device: ${record.name}") }
    }

    /* ------------------------------- chat ------------------------------- */

    fun newConversation() {
        viewModelScope.launch {
            val id = _uid.value ?: return@launch
            val now = System.currentTimeMillis()
            val conversation = Conversation(
                id = "conv_${UUID.randomUUID()}",
                uid = id,
                title = "New conversation",
                messageCount = 0,
                pinned = false,
                originDeviceId = deviceId,
                createdAt = now,
                updatedAt = now,
                version = 1,
            )
            repository.saveConversation(conversation)
            _activeConversationId.value = conversation.id
        }
    }

    fun selectConversation(id: String) {
        _activeConversationId.value = id
    }

    fun clearError() {
        _lastError.value = null
    }

    fun send(prompt: String, taskType: TaskType? = null) {
        val id = _uid.value ?: return
        if (_busy.value) return
        val text = prompt.trim()
        if (text.isEmpty()) return

        viewModelScope.launch {
            _busy.value = true
            _lastError.value = null
            _streamText.value = ""
            try {
                val conversationId = _activeConversationId.value ?: createConversation(id, text)

                val userMessage = ChatMessage(
                    id = "msg_${UUID.randomUUID()}",
                    conversationId = conversationId,
                    uid = id,
                    role = MessageRole.USER,
                    text = text,
                    source = SourceLabel.NONE,
                    deviceId = deviceId,
                    createdAt = System.currentTimeMillis(),
                )
                repository.saveMessage(userMessage)
                bumpConversation(id, conversationId, text, 1)

                // Device actions run before the model: they must work even when the
                // network (or the model) is unavailable.
                DeviceCommandParser.parse(text)?.let { command ->
                    val reply = DeviceActions.execute(getApplication(), command)
                    log("ok", "Device action: ${command::class.simpleName}")
                    repository.saveMessage(
                        ChatMessage(
                            id = "msg_${UUID.randomUUID()}",
                            conversationId = conversationId,
                            uid = id,
                            role = MessageRole.ASSISTANT,
                            text = reply,
                            source = SourceLabel.ON_DEVICE,
                            model = "device tools",
                            reason = command::class.simpleName,
                            deviceId = deviceId,
                            createdAt = System.currentTimeMillis(),
                        ),
                    )
                    bumpConversation(id, conversationId, reply, 1)
                    return@launch
                }

                val type = taskType ?: InferenceRouter.inferTaskType(text)
                val relevant = relevantMemories(text)
                val system = systemPrompt(type) + memoryContext(relevant)
                // Multi-turn = Veronica has already replied here. The user message was
                // just persisted, so counting user messages would always be true and
                // would force every single-turn-capable request into the cloud.
                val isMultiTurn = messages.value.any { it.role == MessageRole.ASSISTANT }
                log("info", "Routing \"${type.name.lowercase()}\"…")

                val result = engine.run(
                    prompt = text,
                    taskType = type,
                    system = system,
                    isMultiTurn = isMultiTurn,
                    online = online,
                )

                if (!result.success) {
                    _lastError.value = UiError(
                        message = result.error ?: result.reason,
                        recovery = result.recovery,
                        code = result.code?.name,
                    )
                    log("error", result.error ?: result.reason)
                    return@launch
                }

                log(
                    if (result.fellBack) "warn" else "ok",
                    "Answered via ${result.source.name.lowercase()} (${result.model}) in ${result.latencyMs}ms.",
                )

                repository.saveMessage(
                    ChatMessage(
                        id = "msg_${UUID.randomUUID()}",
                        conversationId = conversationId,
                        uid = id,
                        role = MessageRole.ASSISTANT,
                        text = result.text,
                        source = if (result.source == com.veronica.app.domain.InferenceSource.ON_DEVICE) SourceLabel.ON_DEVICE else SourceLabel.CLOUD,
                        model = result.model,
                        reason = result.reason,
                        deviceId = deviceId,
                        createdAt = System.currentTimeMillis(),
                    ),
                )
                bumpConversation(id, conversationId, result.text, 1)
            } catch (err: Throwable) {
                _lastError.value = UiError(err.message ?: "Something went wrong")
                log("error", err.message ?: "send failed")
            } finally {
                _busy.value = false
                _streamText.value = ""
            }
        }
    }

    private suspend fun createConversation(uid: String, seed: String): String {
        val now = System.currentTimeMillis()
        val conversation = Conversation(
            id = "conv_${UUID.randomUUID()}",
            uid = uid,
            title = seed.replace(Regex("\\s+"), " ").trim().take(60).ifEmpty { "New conversation" },
            messageCount = 0,
            pinned = false,
            originDeviceId = deviceId,
            createdAt = now,
            updatedAt = now,
            version = 1,
        )
        repository.saveConversation(conversation)
        _activeConversationId.value = conversation.id
        return conversation.id
    }

    private suspend fun bumpConversation(uid: String, conversationId: String, preview: String, increment: Int) {
        val existing = conversations.value.firstOrNull { it.id == conversationId } ?: return
        repository.saveConversation(
            existing.copy(
                lastMessagePreview = preview.take(200),
                messageCount = existing.messageCount + increment,
                updatedAt = System.currentTimeMillis(),
                version = existing.version + 1,
            ),
        )
    }

    /* ------------------------------ agents ------------------------------ */

    fun runGoal(goal: String) {
        val id = _uid.value ?: return
        if (_busy.value) return
        val text = goal.trim()
        if (text.isEmpty()) return

        viewModelScope.launch {
            _busy.value = true
            _lastError.value = null
            try {
                val conversationId = _activeConversationId.value ?: createConversation(id, text)
                repository.saveMessage(
                    ChatMessage(
                        id = "msg_${UUID.randomUUID()}",
                        conversationId = conversationId,
                        uid = id,
                        role = MessageRole.USER,
                        text = text,
                        source = SourceLabel.NONE,
                        deviceId = deviceId,
                        createdAt = System.currentTimeMillis(),
                    ),
                )
                bumpConversation(id, conversationId, text, 1)

                log("info", "Planning goal: $text")
                val plan = Planner.heuristic(text)
                val context = toolContext(id)
                var task = agents.taskFromPlan(plan, conversationId, context)
                repository.saveTask(task)
                log("info", "Plan ready — ${plan.steps.size} step(s), ${plan.agent.wire} agent.")

                task = agents.execute(task, context, approvedSteps)

                repository.saveMessage(
                    ChatMessage(
                        id = "msg_${UUID.randomUUID()}",
                        conversationId = conversationId,
                        uid = id,
                        role = MessageRole.ASSISTANT,
                        text = task.result ?: when (task.status) {
                            TaskStatus.AWAITING_APPROVAL -> "I need your approval before I continue. Open Tasks to review the step."
                            else -> "Task finished with status: ${task.status.wire}."
                        },
                        source = SourceLabel.CLOUD,
                        model = "orchestrator",
                        reason = "Agent ${task.agent.wire} · ${task.steps.size} steps",
                        deviceId = deviceId,
                        createdAt = System.currentTimeMillis(),
                    ),
                )
                bumpConversation(id, conversationId, text, 1)
            } catch (err: Throwable) {
                _lastError.value = UiError(err.message ?: "The goal failed")
                log("error", err.message ?: "goal failed")
            } finally {
                _busy.value = false
            }
        }
    }

    fun approveStep(taskId: String, stepId: String) {
        val task = tasks.value.firstOrNull { it.id == taskId } ?: return
        approvedSteps.add(stepId)
        resume(task.copy(steps = task.steps.map { if (it.id == stepId) it.copy(status = StepStatus.PENDING) else it }))
    }

    fun skipStep(taskId: String, stepId: String) {
        val task = tasks.value.firstOrNull { it.id == taskId } ?: return
        resume(task.copy(steps = task.steps.map { if (it.id == stepId) it.copy(status = StepStatus.SKIPPED) else it }))
    }

    fun cancelTask(taskId: String) {
        val task = tasks.value.firstOrNull { it.id == taskId } ?: return
        viewModelScope.launch {
            repository.saveTask(
                task.copy(status = TaskStatus.CANCELLED, needsApproval = false, updatedAt = System.currentTimeMillis(), version = task.version + 1),
            )
            log("warn", "Task cancelled: ${task.title}")
        }
    }

    private fun resume(task: VeronicaTask) {
        val id = _uid.value ?: return
        viewModelScope.launch {
            _busy.value = true
            try {
                val context = toolContext(id)
                repository.saveTask(task)
                agents.execute(task, context, approvedSteps)
            } finally {
                _busy.value = false
            }
        }
    }

    private fun toolContext(ownerUid: String) = object : AgentToolContext {
        override val uid: String = ownerUid
        override val deviceId: String = this@VeronicaViewModel.deviceId
        override val memories: List<MemoryRecord> = this@VeronicaViewModel.memories.value
        override val privacy: PrivacySettings = _privacy.value

        override suspend fun saveMemory(memory: MemoryRecord) {
            withContext(Dispatchers.IO) { repository.saveMemory(memory) }
        }

        override suspend fun saveTask(task: VeronicaTask) {
            withContext(Dispatchers.IO) { repository.saveTask(task) }
        }

        override suspend fun log(message: String) {
            log("info", message)
        }

        override suspend fun runInference(
            prompt: String,
            taskType: TaskType,
            mode: InferenceMode?,
            system: String,
        ): EngineResult = engine.run(
            prompt = prompt,
            taskType = taskType,
            system = system,
            mode = mode,
            isMultiTurn = false,
            online = online,
        )
    }

    /* ------------------------------ memory ------------------------------ */

    fun addMemory(title: String, content: String, category: MemoryCategory, isPrivate: Boolean, pinned: Boolean) {
        val id = _uid.value ?: return
        viewModelScope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            repository.saveMemory(
                MemoryRecord(
                    id = "mem_${UUID.randomUUID()}",
                    uid = id,
                    category = category,
                    title = title.trim().take(200).ifEmpty { "Untitled" },
                    content = content.trim().take(20_000),
                    sensitivity = if (isPrivate) Sensitivity.PRIVATE else Sensitivity.NORMAL,
                    pinned = pinned,
                    createdAt = now,
                    updatedAt = now,
                ),
            )
            log("ok", "Memory saved: $title")
        }
    }

    fun deleteMemory(memoryId: String) {
        val id = _uid.value ?: return
        viewModelScope.launch(Dispatchers.IO) { repository.deleteMemory(id, memoryId) }
    }

    fun toggleMemoryPin(memory: MemoryRecord) {
        viewModelScope.launch(Dispatchers.IO) {
            repository.saveMemory(memory.copy(pinned = !memory.pinned, updatedAt = System.currentTimeMillis()))
        }
    }

    private fun relevantMemories(query: String): List<MemoryRecord> {
        val terms = query.lowercase().split(Regex("\\s+")).filter { it.length > 3 }
        if (terms.isEmpty()) return memories.value.take(8)
        return memories.value
            .map { memory ->
                val haystack = "${memory.title} ${memory.content} ${memory.tags.joinToString(" ")}".lowercase()
                memory to terms.count { haystack.contains(it) }
            }
            .filter { it.second > 0 }
            .sortedByDescending { it.second }
            .take(6)
            .map { it.first }
    }

    private fun memoryContext(rows: List<MemoryRecord>): String {
        if (rows.isEmpty()) return ""
        val block = rows.joinToString("\n") { "- [${it.category.wire}] ${it.title}: ${it.content.take(400)}" }
        return "\n\nSaved memory the user approved:\n$block"
    }

    /* ------------------------------- misc ------------------------------- */

    fun log(level: String, message: String) {
        _log.value = (_log.value + LogEntry(UUID.randomUUID().toString(), System.currentTimeMillis(), level, message)).takeLast(200)
    }

    private fun isOnline(context: Context): Boolean {
        val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val network = manager.activeNetwork ?: return false
        val caps = manager.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun systemPrompt(type: TaskType): String = when (type) {
        TaskType.SUMMARIZE -> "Summarise faithfully and briefly. Keep names, numbers and dates."
        TaskType.CLASSIFY -> "Classify the text into exactly one label. Reply with the label only."
        TaskType.EXTRACT_TASKS -> "Extract action items as short imperative task titles, one per line."
        TaskType.REWRITE -> "Rewrite for clarity and tone. Return only the rewritten text."
        TaskType.RESEARCH -> "You are Veronica's Research Agent. Give a short answer, then evidence, then next actions."
        TaskType.DOCUMENT_ANALYSIS -> "Answer only from the supplied document. If it is not there, say so."
        TaskType.VISION -> "Describe and analyse the attached image accurately. Do not speculate outside the frame."
        TaskType.TOOL_CALLING -> "You are Veronica's planner. Produce short, executable steps."
        else -> "You are Veronica, the user's personal AI operating layer. Be direct, be honest about where you are running, never invent facts."
    }
}

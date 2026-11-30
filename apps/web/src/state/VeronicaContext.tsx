import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_AI_PREFERENCES,
  DEFAULT_PRIVACY,
  inferTaskType,
  newId,
  now,
  searchMemories,
  titleFromPrompt,
  type AiPreferences,
  type ChatMessage,
  type Conversation,
  type DeviceRecord,
  type ImageInput,
  type InferenceMode,
  type MemoryCategory,
  type MemoryRecord,
  type PrivacySettings,
  type TaskType,
  type VeronicaTask,
} from "@veronica/contracts";
import { TASK_TYPE_SYSTEM, VERONICA_SYSTEM, buildMemoryContext } from "@veronica/prompts";
import { getBackend, LocalBackend, type DataBackend } from "@/data";
import { getProvider } from "@/ai";
import type { InferenceAvailability } from "@/ai/availability";
import { HybridEngine } from "@/ai/hybrid";
import {
  approvalReason,
  executeTask,
  planGoal,
  stepNeedsApproval,
  taskFromPlan,
} from "@/ai/orchestrator";
import type { ToolContext } from "@/ai/tools";
import { deviceName, environmentLabel, probeCapabilities, APP_VERSION } from "@/lib/platform";
import { useAuth, type Session } from "./auth";

export type LogLevel = "debug" | "info" | "warn" | "error" | "ok";

export interface LogEntry {
  id: string;
  at: number;
  level: LogLevel;
  message: string;
}

export interface Toast {
  id: string;
  message: string;
  kind: "info" | "success" | "error";
}

export interface SendOptions {
  taskType?: TaskType;
  images?: ImageInput[];
  mode?: InferenceMode;
}

interface VeronicaValue {
  session: Session | null;
  authLoading: boolean;
  authError: string | null;
  firebaseMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;

  backend: DataBackend;
  deviceId: string;
  device: DeviceRecord | null;
  devices: DeviceRecord[];
  engine: HybridEngine;
  availability: InferenceAvailability;
  probe: () => Promise<void>;
  prepareOnDevice: () => Promise<void>;
  downloadProgress: number | null;

  conversations: Conversation[];
  activeConversationId: string | null;
  activeConversation: Conversation | null;
  selectConversation: (id: string) => void;
  newConversation: () => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;

  messages: ChatMessage[];
  send: (prompt: string, opts?: SendOptions) => Promise<void>;
  busy: boolean;
  streamText: string;
  stop: () => void;
  lastError: { message: string; recovery?: string; code?: string } | null;
  clearError: () => void;

  tasks: VeronicaTask[];
  runGoal: (goal: string) => Promise<void>;
  approveStep: (taskId: string, stepId: string) => Promise<void>;
  skipStep: (taskId: string, stepId: string) => Promise<void>;
  cancelTask: (taskId: string) => Promise<void>;
  pendingApproval: { task: VeronicaTask; reason: string } | null;

  memories: MemoryRecord[];
  addMemory: (draft: {
    title: string;
    content: string;
    category: MemoryCategory;
    tags?: string[];
    private?: boolean;
    pinned?: boolean;
  }) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  toggleMemoryPin: (id: string) => Promise<void>;

  prefs: AiPreferences;
  privacy: PrivacySettings;
  updatePrefs: (patch: Partial<AiPreferences>) => Promise<void>;
  updatePrivacy: (patch: Partial<PrivacySettings>) => Promise<void>;

  log: LogEntry[];
  toasts: Toast[];
  pushToast: (message: string, kind?: Toast["kind"]) => void;
  dismissToast: (id: string) => void;
}

const VeronicaContext = createContext<VeronicaValue | null>(null);

const DEVICE_KEY = "veronica.device.id";

export function VeronicaProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const backend = useMemo<DataBackend>(() => getBackend(), []);

  const [deviceId] = useState<string>(() => {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = newId("dev");
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  });

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [tasks, setTasks] = useState<VeronicaTask[]>([]);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<AiPreferences>(DEFAULT_AI_PREFERENCES);
  const [privacy, setPrivacy] = useState<PrivacySettings>(DEFAULT_PRIVACY);

  const [busy, setBusy] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [lastError, setLastError] = useState<VeronicaValue["lastError"]>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const engine = useMemo(
    () =>
      new HybridEngine({
        provider: getProvider(),
        defaultMode: DEFAULT_AI_PREFERENCES.defaultMode,
        localOnlyMode: false,
        cloudModel: DEFAULT_AI_PREFERENCES.cloudModel,
      }),
    [],
  );

  const [availability, setAvailability] = useState<InferenceAvailability>(engine.current);

  const abortRef = useRef<AbortController | null>(null);
  const approvedRef = useRef<Set<string>>(new Set());

  // Mutable mirrors for use inside stable callbacks.
  const mirror = useRef({
    conversations,
    messages,
    tasks,
    memories,
    prefs,
    privacy,
    activeConversationId,
    session: auth.session,
  });
  mirror.current = {
    conversations,
    messages,
    tasks,
    memories,
    prefs,
    privacy,
    activeConversationId,
    session: auth.session,
  };

  const pushLog = useCallback((level: LogLevel, message: string) => {
    setLog((prev) => [
      ...prev.slice(-249),
      { id: newId("log"), at: Date.now(), level, message },
    ]);
  }, []);

  const pushToast = useCallback((message: string, kind: Toast["kind"] = "info") => {
    const id = newId("toast");
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /* ---------------------------------------------------------------- */
  /* Load preferences                                                 */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    if (!auth.session) return;
    const uid = auth.session.uid;
    let cancelled = false;
    (async () => {
      const [p, s] = await Promise.all([
        backend.loadSettings<AiPreferences>(uid, "ai_preferences"),
        backend.loadSettings<PrivacySettings>(uid, "privacy"),
      ]);
      if (cancelled) return;
      const nextPrefs = p ? { ...DEFAULT_AI_PREFERENCES, ...p } : DEFAULT_AI_PREFERENCES;
      const nextPrivacy = s ? { ...DEFAULT_PRIVACY, ...s } : DEFAULT_PRIVACY;
      setPrefs(nextPrefs);
      setPrivacy(nextPrivacy);
      engine.updateOptions({
        defaultMode: nextPrivacy.localOnlyMode ? "ONLY_ON_DEVICE" : nextPrefs.defaultMode,
        localOnlyMode: nextPrivacy.localOnlyMode,
        cloudModel: nextPrefs.cloudModel,
      });
    })().catch((err: unknown) => {
      pushLog("warn", `Could not load settings: ${String(err)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [auth.session, backend, engine, pushLog]);

  /* ---------------------------------------------------------------- */
  /* Realtime subscriptions                                           */
  /* ---------------------------------------------------------------- */
  useEffect(() => {
    if (!auth.session) {
      setConversations([]);
      setTasks([]);
      setMemories([]);
      setDevices([]);
      setMessages([]);
      return;
    }
    const uid = auth.session.uid;
    const unsubs = [
      backend.watchConversations(uid, setConversations),
      backend.watchTasks(uid, setTasks),
      backend.watchMemories(uid, setMemories),
      backend.watchDevices(uid, setDevices),
    ];
    return () => unsubs.forEach((u) => u());
  }, [auth.session, backend]);

  useEffect(() => {
    if (!auth.session || !activeConversationId) {
      setMessages([]);
      return;
    }
    return backend.watchMessages(auth.session.uid, activeConversationId, setMessages);
  }, [auth.session, backend, activeConversationId]);

  // Auto-select the most recent conversation once data arrives.
  useEffect(() => {
    if (activeConversationId) {
      const stillThere = conversations.some((c) => c.id === activeConversationId);
      if (stillThere) return;
    }
    const first = conversations[0];
    setActiveConversationId(first ? first.id : null);
  }, [conversations, activeConversationId]);

  /* ---------------------------------------------------------------- */
  /* Availability probe + device registration                         */
  /* ---------------------------------------------------------------- */
  const probe = useCallback(async () => {
    const next = await engine.probe();
    setAvailability(next);
    pushLog(
      "info",
      next.onDevice.available
        ? `On-device: ${next.onDevice.label}`
        : `On-device unavailable: ${next.onDevice.detail}`,
    );
  }, [engine, pushLog]);

  useEffect(() => {
    void probe();
  }, [probe]);

  useEffect(() => {
    engine.updateOptions({
      defaultMode: privacy.localOnlyMode ? "ONLY_ON_DEVICE" : prefs.defaultMode,
      localOnlyMode: privacy.localOnlyMode,
      cloudModel: prefs.cloudModel,
    });
  }, [engine, prefs, privacy]);

  const device = useMemo<DeviceRecord | null>(() => {
    if (!auth.session) return null;
    return {
      id: deviceId,
      uid: auth.session.uid,
      name: deviceName(),
      platform: "web",
      appVersion: APP_VERSION,
      environment: environmentLabel(),
      capabilities: probeCapabilities(availability.onDevice.available),
      lastActiveAt: now(),
      registeredAt: now(),
    };
  }, [auth.session, deviceId, availability.onDevice.available]);

  useEffect(() => {
    if (!auth.session || !device || availability.probedAt === 0) return;
    const uid = auth.session.uid;
    void backend.saveDevice({ ...device, registeredAt: Date.now() });
    pushLog("ok", `Registered this device: ${device.name}`);

    const beat = () => {
      void backend.touchDevice(uid, deviceId, Date.now());
    };
    const interval = window.setInterval(beat, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Deliberately not re-registering on every capability change beyond probe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session?.uid, deviceId, availability.probedAt]);

  /* ---------------------------------------------------------------- */
  /* Conversations                                                    */
  /* ---------------------------------------------------------------- */
  const createConversation = useCallback(
    async (seed: string): Promise<Conversation> => {
      const session = mirror.current.session;
      if (!session) throw new Error("Not signed in.");
      const ts = Date.now();
      const conv: Conversation = {
        id: newId("conv"),
        uid: session.uid,
        title: titleFromPrompt(seed),
        messageCount: 0,
        pinned: false,
        originDeviceId: deviceId,
        createdAt: ts,
        updatedAt: ts,
        version: 1,
      };
      await backend.saveConversation(conv);
      setActiveConversationId(conv.id);
      pushLog("info", `New conversation: ${conv.title}`);
      return conv;
    },
    [backend, deviceId, pushLog],
  );

  const newConversation = useCallback(async () => {
    await createConversation("New conversation");
  }, [createConversation]);

  const bumpConversation = useCallback(
    async (conversationId: string, preview: string, increment: number) => {
      const conv = mirror.current.conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      await backend.saveConversation({
        ...conv,
        lastMessagePreview: preview.slice(0, 200),
        messageCount: conv.messageCount + increment,
        updatedAt: Date.now(),
        version: conv.version + 1,
      });
    },
    [backend],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      if (!auth.session) return;
      await backend.deleteConversation(auth.session.uid, id);
      if (mirror.current.activeConversationId === id) setActiveConversationId(null);
      pushLog("info", "Conversation deleted.");
    },
    [auth.session, backend, pushLog],
  );

  const selectConversation = useCallback((id: string) => {
    setActiveConversationId(id);
  }, []);

  /* ---------------------------------------------------------------- */
  /* Chat                                                             */
  /* ---------------------------------------------------------------- */
  const appendMessage = useCallback(
    async (msg: ChatMessage) => {
      await backend.saveMessage(msg);
    },
    [backend],
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    pushLog("warn", "Request cancelled.");
  }, [pushLog]);

  const send = useCallback(
    async (prompt: string, opts?: SendOptions) => {
      const session = mirror.current.session;
      if (!session || busy) return;
      const text = prompt.trim();
      if (!text && !opts?.images?.length) return;

      setLastError(null);
      setBusy(true);
      setStreamText("");
      const ac = new AbortController();
      abortRef.current = ac;

      try {
        let conversationId = mirror.current.activeConversationId;
        if (!conversationId) {
          const conv = await createConversation(text || "Image analysis");
          conversationId = conv.id;
        }
        const uid = session.uid;
        const ts = Date.now();

        const userMessage: ChatMessage = {
          id: newId("msg"),
          conversationId,
          uid,
          role: "user",
          text: text || "(image)",
          source: "NONE",
          ...(opts?.images?.length
            ? {
                attachments: opts.images.map((img, i) => ({
                  id: newId("att"),
                  kind: "image" as const,
                  name: `image-${i + 1}.${img.mimeType === "image/png" ? "png" : "jpg"}`,
                  mimeType: img.mimeType,
                })),
              }
            : {}),
          deviceId,
          createdAt: ts,
        };
        await appendMessage(userMessage);
        await bumpConversation(conversationId, userMessage.text, 1);

        const taskType = opts?.taskType ?? inferTaskType(text);
        const relevant = searchMemories(mirror.current.memories, text, 6);
        const system = `${TASK_TYPE_SYSTEM[taskType] ?? VERONICA_SYSTEM}${buildMemoryContext(relevant)}`;
        // "Multi-turn" means Veronica has already replied in this conversation.
        // Counting user messages is wrong here: the current message is already saved,
        // which would make every request look multi-turn and force it to the cloud.
        const isMultiTurn = mirror.current.messages.some((m) => m.role === "assistant");

        pushLog(
          "info",
          `Routing "${taskType}" (${isMultiTurn ? "multi-turn" : "single-turn"})…`,
        );

        const streaming = mirror.current.prefs.streamingEnabled;
        const res = await engine.run({
          prompt: text,
          taskType,
          ...(opts?.mode ? { mode: opts.mode } : {}),
          ...(opts?.images ? { images: opts.images } : {}),
          isMultiTurn,
          system,
          signal: ac.signal,
          ...(streaming
            ? {
                onToken: (chunk: string) => {
                  setStreamText((prev) => prev + chunk);
                },
              }
            : {}),
        });

        if (!res.success) {
          setLastError({
            message: res.error ?? res.reason,
            ...(res.recovery ? { recovery: res.recovery } : {}),
            ...(res.code ? { code: res.code } : {}),
          });
          pushLog("error", res.error ?? res.reason);
          setStreamText("");
          return;
        }

        pushLog(
          res.fellBack ? "warn" : "ok",
          `Answered via ${res.source === "ON_DEVICE" ? "on-device" : "cloud"} (${res.model}) in ${res.latencyMs}ms.`,
        );

        const assistantMessage: ChatMessage = {
          id: newId("msg"),
          conversationId,
          uid,
          role: "assistant",
          text: res.text,
          source: res.source,
          model: res.model,
          reason: res.reason,
          deviceId,
          createdAt: Date.now(),
        };
        await appendMessage(assistantMessage);
        await bumpConversation(conversationId, res.text, 1);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        const message = err instanceof Error ? err.message : String(err);
        setLastError({ message });
        pushLog("error", message);
      } finally {
        setBusy(false);
        setStreamText("");
        abortRef.current = null;
      }
    },
    [appendMessage, bumpConversation, busy, createConversation, deviceId, engine, pushLog],
  );

  /* ---------------------------------------------------------------- */
  /* Agents                                                           */
  /* ---------------------------------------------------------------- */
  const toolContext = useCallback((): ToolContext => {
    const session = mirror.current.session;
    if (!session) throw new Error("Not signed in.");
    return {
      uid: session.uid,
      deviceId,
      engine,
      memories: mirror.current.memories,
      privacy: mirror.current.privacy,
      log: pushLog,
      saveMemory: (m) => backend.saveMemory(m),
      createTask: (t) => backend.saveTask(t),
    };
  }, [backend, deviceId, engine, pushLog]);

  const runGoal = useCallback(
    async (goal: string) => {
      if (!mirror.current.session || busy) return;
      const g = goal.trim();
      if (!g) return;
      setBusy(true);
      setLastError(null);
      try {
        let conversationId = mirror.current.activeConversationId;
        if (!conversationId) {
          const conv = await createConversation(g);
          conversationId = conv.id;
        }
        const session = mirror.current.session;
        if (!session) return;

        await appendMessage({
          id: newId("msg"),
          conversationId,
          uid: session.uid,
          role: "user",
          text: g,
          source: "NONE",
          deviceId,
          createdAt: Date.now(),
        });
        await bumpConversation(conversationId, g, 1);

        pushLog("info", `Planning goal: ${g}`);
        const plan = await planGoal(g, engine);
        pushLog("info", `Plan ready — ${plan.steps.length} step(s), ${plan.agent} agent.`);

        const task = taskFromPlan(plan, {
          uid: session.uid,
          deviceId,
          conversationId,
        });
        await backend.saveTask(task);

        const final = await executeTask(task, {
          ctx: toolContext(),
          approved: approvedRef.current,
          saveTask: (t) => backend.saveTask(t),
        });

        await appendMessage({
          id: newId("msg"),
          conversationId,
          uid: session.uid,
          role: "assistant",
          text:
            final.result ??
            (final.status === "awaiting_approval"
              ? "I need your approval before I continue. Open Tasks to review the step."
              : `Task finished with status: ${final.status}.`),
          source: "CLOUD",
          model: "orchestrator",
          reason: `Agent ${final.agent} · ${final.steps.length} steps`,
          deviceId,
          createdAt: Date.now(),
        });
        await bumpConversation(conversationId, g, 1);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setLastError({ message });
        pushLog("error", `Goal failed: ${message}`);
      } finally {
        setBusy(false);
      }
    },
    [appendMessage, backend, bumpConversation, busy, createConversation, deviceId, engine, pushLog, toolContext],
  );

  const resumeTask = useCallback(
    async (task: VeronicaTask, approveStepId?: string, skipStepId?: string) => {
      setBusy(true);
      try {
        let patched = task;
        if (approveStepId) {
          approvedRef.current.add(approveStepId);
          patched = {
            ...patched,
            status: "running",
            needsApproval: false,
            steps: patched.steps.map((s) =>
              s.id === approveStepId ? { ...s, status: "pending" as const } : s,
            ),
          };
        }
        if (skipStepId) {
          patched = {
            ...patched,
            steps: patched.steps.map((s) =>
              s.id === skipStepId ? { ...s, status: "skipped" as const } : s,
            ),
          };
        }
        patched = { ...patched, updatedAt: Date.now(), version: patched.version + 1 };
        await backend.saveTask(patched);
        await executeTask(patched, {
          ctx: toolContext(),
          approved: approvedRef.current,
          saveTask: (t) => backend.saveTask(t),
        });
      } catch (err) {
        pushLog("error", `Resume failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setBusy(false);
      }
    },
    [backend, pushLog, toolContext],
  );

  const approveStep = useCallback(
    async (taskId: string, stepId: string) => {
      const task = mirror.current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      pushLog("ok", "Step approved.");
      await resumeTask(task, stepId, undefined);
    },
    [pushLog, resumeTask],
  );

  const skipStep = useCallback(
    async (taskId: string, stepId: string) => {
      const task = mirror.current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      pushLog("warn", "Step skipped.");
      await resumeTask(task, undefined, stepId);
    },
    [pushLog, resumeTask],
  );

  const cancelTask = useCallback(
    async (taskId: string) => {
      const task = mirror.current.tasks.find((t) => t.id === taskId);
      if (!task) return;
      await backend.saveTask({
        ...task,
        status: "cancelled",
        needsApproval: false,
        updatedAt: Date.now(),
        version: task.version + 1,
      });
      pushLog("warn", `Task cancelled: ${task.title}`);
    },
    [backend, pushLog],
  );

  const pendingApproval = useMemo(() => {
    const task = tasks.find((t) => t.status === "awaiting_approval");
    if (!task) return null;
    const step =
      task.steps.find((s) => s.status === "awaiting_approval") ??
      task.steps.find((s) => s.status === "pending");
    if (!step) return null;
    const needs = stepNeedsApproval(
      step.tool,
      privacy,
      approvedRef.current,
      step.id,
    );
    if (!needs) return null;
    return {
      task,
      reason: step.tool ? approvalReason(step.tool) : "This step needs your approval.",
    };
  }, [tasks, privacy]);

  /* ---------------------------------------------------------------- */
  /* Memory                                                           */
  /* ---------------------------------------------------------------- */
  const addMemory = useCallback(
    async (draft: {
      title: string;
      content: string;
      category: MemoryCategory;
      tags?: string[];
      private?: boolean;
      pinned?: boolean;
    }) => {
      const session = mirror.current.session;
      if (!session) return;
      const ts = Date.now();
      const memory: MemoryRecord = {
        id: newId("mem"),
        uid: session.uid,
        category: draft.category,
        title: draft.title.trim().slice(0, 200) || "Untitled",
        content: draft.content.trim().slice(0, 20_000),
        tags: draft.tags ?? [],
        sensitivity: draft.private ? "private" : "normal",
        pinned: draft.pinned ?? false,
        createdAt: ts,
        updatedAt: ts,
      };
      await backend.saveMemory(memory);
      pushToast("Saved to memory", "success");
      pushLog("ok", `Memory saved: ${memory.title}`);
    },
    [backend, pushLog, pushToast],
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      const session = mirror.current.session;
      if (!session) return;
      await backend.deleteMemory(session.uid, id);
      pushLog("info", "Memory deleted.");
    },
    [backend, pushLog],
  );

  const toggleMemoryPin = useCallback(
    async (id: string) => {
      const memory = mirror.current.memories.find((m) => m.id === id);
      if (!memory) return;
      await backend.saveMemory({
        ...memory,
        pinned: !memory.pinned,
        updatedAt: Date.now(),
      });
    },
    [backend],
  );

  /* ---------------------------------------------------------------- */
  /* Settings + device                                                */
  /* ---------------------------------------------------------------- */
  const updatePrefs = useCallback(
    async (patch: Partial<AiPreferences>) => {
      const session = mirror.current.session;
      if (!session) return;
      const next = { ...mirror.current.prefs, ...patch };
      setPrefs(next);
      await backend.saveSettings(session.uid, "ai_preferences", next);
      engine.updateOptions({
        defaultMode: mirror.current.privacy.localOnlyMode
          ? "ONLY_ON_DEVICE"
          : next.defaultMode,
        cloudModel: next.cloudModel,
      });
    },
    [backend, engine],
  );

  const updatePrivacy = useCallback(
    async (patch: Partial<PrivacySettings>) => {
      const session = mirror.current.session;
      if (!session) return;
      const next = { ...mirror.current.privacy, ...patch };
      setPrivacy(next);
      await backend.saveSettings(session.uid, "privacy", next);
      engine.updateOptions({
        localOnlyMode: next.localOnlyMode,
        defaultMode: next.localOnlyMode ? "ONLY_ON_DEVICE" : mirror.current.prefs.defaultMode,
      });
      if (next.localOnlyMode) pushLog("warn", "Local-only mode enabled.");
    },
    [backend, engine, pushLog],
  );

  const prepareOnDevice = useCallback(async () => {
    setDownloadProgress(0);
    try {
      await engine.prepareOnDevice((v) => setDownloadProgress(v));
      await probe();
      pushToast("On-device model ready", "success");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      pushLog("error", `Model download failed: ${message}`);
      pushToast(message, "error");
    } finally {
      setDownloadProgress(null);
    }
  }, [engine, probe, pushLog, pushToast]);

  const signOut = useCallback(async () => {
    abortRef.current?.abort();
    setActiveConversationId(null);
    setConversations([]);
    setMessages([]);
    setTasks([]);
    setMemories([]);
    setDevices([]);
    await auth.signOut();
  }, [auth]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId],
  );

  const value: VeronicaValue = {
    session: auth.session,
    authLoading: auth.loading,
    authError: auth.error,
    firebaseMode: auth.firebaseMode,
    signIn: auth.signIn,
    signUp: auth.signUp,
    signInWithGoogle: auth.signInWithGoogle,
    signOut,

    backend,
    deviceId,
    device,
    devices,
    engine,
    availability,
    probe,
    prepareOnDevice,
    downloadProgress,

    conversations,
    activeConversationId,
    activeConversation,
    selectConversation,
    newConversation,
    deleteConversation,

    messages,
    send,
    busy,
    streamText,
    stop,
    lastError,
    clearError: () => setLastError(null),

    tasks,
    runGoal,
    approveStep,
    skipStep,
    cancelTask,
    pendingApproval,

    memories,
    addMemory,
    deleteMemory,
    toggleMemoryPin,

    prefs,
    privacy,
    updatePrefs,
    updatePrivacy,

    log,
    toasts,
    pushToast,
    dismissToast,
  };

  return <VeronicaContext.Provider value={value}>{children}</VeronicaContext.Provider>;
}

export function useVeronica(): VeronicaValue {
  const ctx = useContext(VeronicaContext);
  if (!ctx) throw new Error("useVeronica must be used inside <VeronicaProvider>");
  return ctx;
}

export function useIsLocalBackend(): boolean {
  return getBackend() instanceof LocalBackend;
}

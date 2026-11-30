/**
 * Inference contracts.
 *
 * These types are the shared language between the Web client (TypeScript) and the
 * Android client (Kotlin mirrors in `ui/../ai/Inference.kt`). They exist so that the
 * two clients cannot drift into being separate products.
 *
 * Platform reality these types encode (do not "simplify" it away):
 *  - On-device Gemini Nano is SINGLE-TURN text + a single image, plus structured output.
 *  - Multi-turn chat, PDF, audio, video and tool/function calling are CLOUD-ONLY.
 *  - Availability must be detected at runtime. Never assume a device has Nano.
 */

export type InferenceMode =
  | "PREFER_ON_DEVICE"
  | "ONLY_ON_DEVICE"
  | "PREFER_IN_CLOUD"
  | "ONLY_IN_CLOUD";

export type InferenceSource = "ON_DEVICE" | "CLOUD";

export type TaskType =
  | "summarize"
  | "classify"
  | "extract_tasks"
  | "rewrite"
  | "sensitive"
  | "vision"
  | "research"
  | "chat"
  | "document_analysis"
  | "tool_calling";

export type AttachmentKind = "image" | "pdf" | "audio" | "video" | "text";

export interface TaskCapability {
  /** Can a single-turn on-device Gemini Nano call fulfil this task at all? */
  localCapable: boolean;
  /** Why not, when `localCapable` is false. Shown to the user, never hidden. */
  cloudReason?: string;
  /** Mode selected when the user expresses no preference. */
  defaultMode: InferenceMode;
}

/**
 * Capability matrix. This is the single source of truth for the routing policy in
 * the competition brief, and it is deliberately conservative.
 */
export const TASK_CAPABILITIES: Record<TaskType, TaskCapability> = {
  summarize: {
    localCapable: true,
    defaultMode: "PREFER_ON_DEVICE",
  },
  classify: {
    localCapable: true,
    defaultMode: "PREFER_ON_DEVICE",
  },
  extract_tasks: {
    localCapable: true,
    defaultMode: "PREFER_ON_DEVICE",
  },
  rewrite: {
    localCapable: true,
    defaultMode: "PREFER_ON_DEVICE",
  },
  sensitive: {
    localCapable: true,
    defaultMode: "ONLY_ON_DEVICE",
  },
  vision: {
    localCapable: true,
    defaultMode: "PREFER_ON_DEVICE",
  },
  research: {
    localCapable: false,
    cloudReason: "Research needs live retrieval and multi-step reasoning.",
    defaultMode: "PREFER_IN_CLOUD",
  },
  chat: {
    localCapable: false,
    cloudReason: "Multi-turn conversation state is cloud-only on both platforms.",
    defaultMode: "PREFER_IN_CLOUD",
  },
  document_analysis: {
    localCapable: false,
    cloudReason: "PDF and long-document analysis are cloud-only.",
    defaultMode: "PREFER_IN_CLOUD",
  },
  tool_calling: {
    localCapable: false,
    cloudReason: "Function/tool calling is cloud-only.",
    defaultMode: "PREFER_IN_CLOUD",
  },
};

export interface ImageInput {
  /** data: URL (base64) — Nano accepts JPEG/PNG. */
  dataUrl: string;
  mimeType: "image/jpeg" | "image/png";
}

export interface AIRequest {
  prompt: string;
  mode: InferenceMode;
  taskType: TaskType;
  /** Optional single image for on-device vision, or several for cloud vision. */
  images?: ImageInput[];
  /** Free-form structured-output schema hint (JSON Schema string) for local calls. */
  responseSchema?: string;
}

export interface AIResponse {
  text: string;
  source: InferenceSource;
  model: string;
  success: boolean;
  latencyMs: number;
  /** True when the caller asked for on-device but policy sent the work to cloud. */
  fellBack: boolean;
  /** Human-readable explanation of the routing decision. Always surfaced in the UI. */
  reason: string;
  error?: string;
}

export const INFERENCE_MODES: InferenceMode[] = [
  "PREFER_ON_DEVICE",
  "ONLY_ON_DEVICE",
  "PREFER_IN_CLOUD",
  "ONLY_IN_CLOUD",
];

export function describeMode(mode: InferenceMode): string {
  switch (mode) {
    case "PREFER_ON_DEVICE":
      return "Prefer on-device";
    case "ONLY_ON_DEVICE":
      return "On-device only";
    case "PREFER_IN_CLOUD":
      return "Prefer cloud";
    case "ONLY_IN_CLOUD":
      return "Cloud only";
  }
}

export function describeSource(source: InferenceSource): string {
  return source === "ON_DEVICE" ? "On-device (Gemini Nano)" : "Cloud (Gemini)";
}

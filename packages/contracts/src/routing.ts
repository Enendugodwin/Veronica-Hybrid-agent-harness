import {
  TASK_CAPABILITIES,
  type AttachmentKind,
  type InferenceMode,
  type InferenceSource,
  type TaskType,
} from "./inference";

/**
 * Routing resolution.
 *
 * Pure, deterministic, dependency-free — mirrored in Kotlin by
 * `com.veronica.app.ai.InferenceRouter`. Both clients MUST produce the same decision
 * for the same input; `tests/routing.test.ts` and `InferenceRouterTest.kt` are the
 * two halves of that guarantee.
 */

export interface RoutingInput {
  taskType: TaskType;
  requestedMode: InferenceMode;
  /** Result of a real runtime availability probe. Never hardcode this to true. */
  onDeviceAvailable: boolean;
  /** True when the conversation already has more than one turn. */
  isMultiTurn?: boolean;
  attachmentKinds?: AttachmentKind[];
  /** Defaults to true. Offline cannot reach the cloud. */
  online?: boolean;
}

export type InferenceErrorCode =
  | "ON_DEVICE_UNAVAILABLE"
  | "TASK_REQUIRES_CLOUD"
  | "MULTI_TURN_REQUIRES_CLOUD"
  | "ATTACHMENT_REQUIRES_CLOUD"
  | "OFFLINE_CLOUD_UNAVAILABLE";

export interface InferencePlan {
  source: InferenceSource;
  /** The mode the request was actually executed under. */
  effectiveMode: InferenceMode;
  /** True when the user's preference could not be honoured. */
  fellBack: boolean;
  /** Always present. Shown in the UI next to the answer. */
  reason: string;
}

export type RoutingDecision =
  | { ok: true; plan: InferencePlan }
  | { ok: false; code: InferenceErrorCode; message: string; recovery: string };

const CLOUD_ONLY_ATTACHMENTS: AttachmentKind[] = ["pdf", "audio", "video"];

/** Can a single-turn, on-device call satisfy this request? */
export function localEligibility(input: RoutingInput): {
  eligible: boolean;
  reason: string;
} {
  const caps = TASK_CAPABILITIES[input.taskType];

  if (!caps.localCapable) {
    return {
      eligible: false,
      reason: caps.cloudReason ?? `${input.taskType} requires cloud inference.`,
    };
  }
  if (input.isMultiTurn) {
    return {
      eligible: false,
      reason: "On-device inference is single-turn only; this conversation needs cloud.",
    };
  }
  const attachments = input.attachmentKinds ?? [];
  const blocking = attachments.filter((k) => CLOUD_ONLY_ATTACHMENTS.includes(k));
  if (blocking.length > 0) {
    return {
      eligible: false,
      reason: `${blocking.join(", ")} input is cloud-only on-device today.`,
    };
  }
  if (!input.onDeviceAvailable) {
    return {
      eligible: false,
      reason: "Gemini Nano is not available on this device/browser.",
    };
  }
  return { eligible: true, reason: "Runs fully on this device." };
}

function failure(
  code: InferenceErrorCode,
  message: string,
  recovery: string,
): RoutingDecision {
  return { ok: false, code, message, recovery };
}

/**
 * Resolve where a request must run.
 *
 * The hard rule from the brief: `ONLY_ON_DEVICE` never silently falls back.
 * It refuses loudly instead, because "local-only" is a privacy promise.
 */
export function resolveInferencePlan(input: RoutingInput): RoutingDecision {
  const online = input.online ?? true;
  const eligibility = localEligibility(input);

  switch (input.requestedMode) {
    case "ONLY_ON_DEVICE": {
      if (!input.onDeviceAvailable) {
        return failure(
          "ON_DEVICE_UNAVAILABLE",
          "On-device only was requested, but Gemini Nano is not available here.",
          "Switch to Prefer cloud, or use a supported Chrome/Android device.",
        );
      }
      if (!eligibility.eligible) {
        // The code must agree with the reason localEligibility produced: an
        // intrinsically cloud-only task is reported as such, even when the request
        // also happens to be multi-turn.
        const caps = TASK_CAPABILITIES[input.taskType];
        const code: InferenceErrorCode = !caps.localCapable
          ? "TASK_REQUIRES_CLOUD"
          : input.isMultiTurn
            ? "MULTI_TURN_REQUIRES_CLOUD"
            : (input.attachmentKinds ?? []).some((k) =>
                  CLOUD_ONLY_ATTACHMENTS.includes(k),
                )
              ? "ATTACHMENT_REQUIRES_CLOUD"
              : "TASK_REQUIRES_CLOUD";
        return failure(
          code,
          eligibility.reason,
          "Switch to Prefer cloud for this request. Veronica will not send it anywhere without your say-so.",
        );
      }
      return {
        ok: true,
        plan: {
          source: "ON_DEVICE",
          effectiveMode: "ONLY_ON_DEVICE",
          fellBack: false,
          reason: "On-device only — nothing leaves this device.",
        },
      };
    }

    case "PREFER_ON_DEVICE": {
      if (eligibility.eligible) {
        return {
          ok: true,
          plan: {
            source: "ON_DEVICE",
            effectiveMode: "PREFER_ON_DEVICE",
            fellBack: false,
            reason: "Preferred on-device inference is available for this task.",
          },
        };
      }
      if (!online) {
        return failure(
          "OFFLINE_CLOUD_UNAVAILABLE",
          `You are offline and this request needs the cloud (${eligibility.reason}).`,
          "Reconnect, or ask something on-device can answer.",
        );
      }
      return {
        ok: true,
        plan: {
          source: "CLOUD",
          effectiveMode: "PREFER_ON_DEVICE",
          fellBack: true,
          reason: `Cloud fallback: ${eligibility.reason}`,
        },
      };
    }

    case "PREFER_IN_CLOUD": {
      if (!online) {
        // Best-effort rescue: if the device could have done it, say so clearly.
        if (eligibility.eligible) {
          return {
            ok: true,
            plan: {
              source: "ON_DEVICE",
              effectiveMode: "PREFER_IN_CLOUD",
              fellBack: true,
              reason: "Offline, so this ran on-device instead of in the cloud.",
            },
          };
        }
        return failure(
          "OFFLINE_CLOUD_UNAVAILABLE",
          "You are offline and this request requires cloud inference.",
          "Reconnect and retry.",
        );
      }
      return {
        ok: true,
        plan: {
          source: "CLOUD",
          effectiveMode: "PREFER_IN_CLOUD",
          fellBack: false,
          reason: "Cloud inference selected.",
        },
      };
    }

    case "ONLY_IN_CLOUD": {
      if (!online) {
        return failure(
          "OFFLINE_CLOUD_UNAVAILABLE",
          "Cloud-only mode was requested while offline.",
          "Reconnect and retry.",
        );
      }
      return {
        ok: true,
        plan: {
          source: "CLOUD",
          effectiveMode: "ONLY_IN_CLOUD",
          fellBack: false,
          reason: "Cloud-only mode.",
        },
      };
    }
  }
}

/** Infer a task type from a raw prompt. Cheap heuristic — the AI may reclassify later. */
export function inferTaskType(prompt: string): TaskType {
  const p = prompt.toLowerCase().trim();
  if (/\b(summar|tl;dr|shorten)\w*/.test(p)) return "summarize";
  if (/\b(classif|categor|label|sentiment)\w*/.test(p)) return "classify";
  if (/\b(extract|pull out|list) .*(task|todo|action item)/.test(p))
    return "extract_tasks";
  if (/\b(rewrite|rephrase|polish|proofread)\w*/.test(p)) return "rewrite";
  if (/\b(research|investigate|find out|compare|sources?)\b/.test(p))
    return "research";
  if (/\b(pdf|document|contract|report file)\b/.test(p))
    return "document_analysis";
  if (p.length < 140 && /\b(summary|summarise|summarize)\b/.test(p))
    return "summarize";
  return "chat";
}

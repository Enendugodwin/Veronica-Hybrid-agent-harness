import {
  describeSource,
  inferTaskType,
  resolveInferencePlan,
  type AIResponse,
  type ImageInput,
  type InferenceErrorCode,
  type InferenceMode,
  type InferenceSource,
  type TaskType,
} from "@veronica/contracts";
import { probeAvailability, UNPROBED, type InferenceAvailability } from "./availability";
import {
  isAbort,
  type InferenceProvider,
} from "./provider";

/**
 * Hybrid inference engine.
 *
 * Owns the routing decision, the fallback policy and the honest reporting of both.
 * Both clients implement this behaviour; the TypeScript version delegates the pure
 * decision to `@veronica/contracts` so it is unit-tested once.
 */

export interface EngineOptions {
  provider: InferenceProvider;
  defaultMode: InferenceMode;
  /** User-facing privacy switch: never send content to the cloud. */
  localOnlyMode: boolean;
  cloudModel: string;
}

export interface EngineRunInput {
  prompt: string;
  taskType?: TaskType;
  mode?: InferenceMode;
  isMultiTurn?: boolean;
  images?: ImageInput[];
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  system: string;
  onToken?: (chunk: string) => void;
  signal?: AbortSignal;
}

export interface EngineResult extends AIResponse {
  code?: InferenceErrorCode;
  recovery?: string;
  taskType: TaskType;
}

const now = () => Date.now();

export class HybridEngine {
  private availability: InferenceAvailability = UNPROBED;
  private opts: EngineOptions;

  constructor(opts: EngineOptions) {
    this.opts = opts;
  }

  updateOptions(patch: Partial<EngineOptions>): void {
    this.opts = { ...this.opts, ...patch };
  }

  get current(): InferenceAvailability {
    return this.availability;
  }

  get providerId(): string {
    return this.opts.provider.id;
  }

  async probe(): Promise<InferenceAvailability> {
    this.availability = await probeAvailability();
    return this.availability;
  }

  /**
   * Trigger the on-device model download. MUST be called from a user gesture
   * (Chrome refuses otherwise), which is why it is a separate explicit action.
   */
  async prepareOnDevice(onProgress?: (value: number) => void): Promise<void> {
    await this.opts.provider.prepareOnDevice(onProgress);
    await this.probe();
  }

  /** Preview the routing decision without running anything (used by the composer). */
  previewRoute(taskType: TaskType, isMultiTurn: boolean): {
    source: InferenceSource;
    reason: string;
    ok: boolean;
  } {
    const decision = resolveInferencePlan({
      taskType,
      requestedMode: this.effectiveMode(),
      onDeviceAvailable: this.availability.onDevice.available,
      isMultiTurn,
      online: navigator.onLine,
    });
    if (!decision.ok) {
      return { source: "CLOUD", reason: decision.message, ok: false };
    }
    return { source: decision.plan.source, reason: decision.plan.reason, ok: true };
  }

  private effectiveMode(): InferenceMode {
    // Local-only is a promise, not a preference: it overrides cloud-preferring modes.
    if (this.opts.localOnlyMode) return "ONLY_ON_DEVICE";
    return this.opts.defaultMode;
  }

  async run(input: EngineRunInput): Promise<EngineResult> {
    const taskType = input.taskType ?? inferTaskType(input.prompt);
    // Local-only is a promise: it overrides even an explicit cloud request.
    const mode: InferenceMode = this.opts.localOnlyMode
      ? "ONLY_ON_DEVICE"
      : (input.mode ?? this.effectiveMode());
    const started = now();

    if (this.availability.probedAt === 0) await this.probe();

    const decision = resolveInferencePlan({
      taskType,
      requestedMode: mode,
      onDeviceAvailable: this.availability.onDevice.available,
      isMultiTurn: input.isMultiTurn ?? false,
      attachmentKinds: (input.images ?? []).length > 0 ? ["image"] : [],
      online: typeof navigator === "undefined" ? true : navigator.onLine,
    });

    if (!decision.ok) {
      return {
        text: "",
        source: "CLOUD",
        model: "none",
        success: false,
        latencyMs: now() - started,
        fellBack: false,
        reason: decision.message,
        error: decision.message,
        code: decision.code,
        recovery: decision.recovery,
        taskType,
      };
    }

    const tryRun = async (source: InferenceSource): Promise<EngineResult> => {
      const res = await this.opts.provider.run({
        taskType,
        source,
        system: input.system,
        prompt: input.prompt,
        images: input.images,
        history: input.history,
        onToken: input.onToken,
        signal: input.signal,
      });
      return {
        text: res.text,
        source: res.actualSource ?? source,
        model: res.model,
        success: true,
        latencyMs: now() - started,
        fellBack: decision.plan.fellBack || source !== decision.plan.source,
        reason: decision.plan.reason,
        taskType,
      };
    };

    try {
      return await tryRun(decision.plan.source);
    } catch (err) {
      if (isAbort(err)) {
        return {
          text: "",
          source: decision.plan.source,
          model: "none",
          success: false,
          latencyMs: now() - started,
          fellBack: decision.plan.fellBack,
          reason: "Cancelled.",
          error: "Cancelled",
          code: "OFFLINE_CLOUD_UNAVAILABLE",
          recovery: "Try again when you are ready.",
          taskType,
        };
      }

      const message = err instanceof Error ? err.message : String(err);

      // Adaptive fallback: an on-device failure under PREFER_ON_DEVICE may retry in
      // cloud. Under ONLY_ON_DEVICE it must fail loudly — that is a privacy boundary.
      const canFallBack =
        decision.plan.source === "ON_DEVICE" &&
        mode === "PREFER_ON_DEVICE" &&
        this.availability.cloud.available;

      if (canFallBack) {
        try {
          const retried = await tryRun("CLOUD");
          return {
            ...retried,
            fellBack: true,
            reason: `${decision.plan.reason} On-device call failed (${message}); retried in cloud.`,
          };
        } catch (err2) {
          return {
            text: "",
            source: "CLOUD",
            model: "none",
            success: false,
            latencyMs: now() - started,
            fellBack: true,
            reason: "Both on-device and cloud inference failed.",
            error: err2 instanceof Error ? err2.message : String(err2),
            taskType,
          };
        }
      }

      return {
        text: "",
        source: decision.plan.source,
        model: "none",
        success: false,
        latencyMs: now() - started,
        fellBack: decision.plan.fellBack,
        reason: `${describeSource(decision.plan.source)} inference failed.`,
        error: message,
        taskType,
      };
    }
  }
}

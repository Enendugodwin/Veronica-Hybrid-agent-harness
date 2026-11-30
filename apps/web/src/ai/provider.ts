import type { ImageInput, InferenceSource, TaskType } from "@veronica/contracts";

/** The narrow seam both inference adapters implement. */

export interface RunRequest {
  taskType: TaskType;
  /** Already resolved by the router — the provider obeys, it does not re-route. */
  source: InferenceSource;
  system: string;
  prompt: string;
  images?: ImageInput[];
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  onToken?: (chunk: string) => void;
  signal?: AbortSignal;
}

export interface ProviderResult {
  text: string;
  /** Human-readable model identifier shown in the UI. */
  model: string;
  /** What actually happened, when the SDK reports it (Firebase AI Logic does). */
  actualSource?: InferenceSource;
}

export interface InferenceProvider {
  readonly id: "firebase" | "demo";
  run(req: RunRequest): Promise<ProviderResult>;
  /** Trigger/await the on-device model download. Must be called from a user gesture. */
  prepareOnDevice(onProgress?: (value: number) => void): Promise<void>;
}

export class InferenceUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InferenceUnavailableError";
  }
}

export function abortError(): Error {
  const e = new Error("aborted");
  e.name = "AbortError";
  return e;
}

export function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

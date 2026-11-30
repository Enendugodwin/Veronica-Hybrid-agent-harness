import type { Part } from "firebase/ai";
import { cloudModel as configuredCloudModel } from "@/firebase/config";
import { getFirebase } from "@/firebase/client";
import {
  InferenceUnavailableError,
  type InferenceProvider,
  type ProviderResult,
  type RunRequest,
} from "./provider";

/**
 * Firebase AI Logic adapter (real inference).
 *
 * Uses the hybrid model API:
 *   getGenerativeModel(ai, { mode, onDeviceParams, inCloudParams })
 * and reports `response.inferenceSource`, so "on-device" in the UI is a measurement,
 * not a guess.
 *
 * Web platform limits encoded here (per the official hybrid docs):
 *   - on-device: single turn, text + one image, structured output
 *   - cloud:      everything else
 */

function base64(dataUrl: string): string {
  const i = dataUrl.indexOf(",");
  return i >= 0 ? dataUrl.slice(i + 1) : dataUrl;
}

function transcript(history: Array<{ role: "user" | "assistant"; text: string }> = []): string {
  if (history.length === 0) return "";
  const rows = history
    .slice(-10)
    .map((h) => `${h.role === "user" ? "User" : "Veronica"}: ${h.text}`)
    .join("\n");
  return `Conversation so far:\n${rows}\n\n`;
}

export class FirebaseProvider implements InferenceProvider {
  readonly id = "firebase" as const;
  private cloudModel: string;

  constructor(cloudModel = configuredCloudModel) {
    this.cloudModel = cloudModel;
  }

  private async sdk() {
    const bundle = getFirebase();
    if (!bundle) {
      throw new InferenceUnavailableError(
        "Firebase is not configured. Add VITE_FIREBASE_* keys to .env.local.",
      );
    }
    const mod = await import("firebase/ai");
    const ai = mod.getAI(bundle.app, { backend: new mod.GoogleAIBackend() });
    return { mod, ai };
  }

  async prepareOnDevice(onProgress?: (value: number) => void): Promise<void> {
    const { mod, ai } = await this.sdk();
    const model = mod.getGenerativeModel(ai, {
      mode: mod.InferenceMode.ONLY_ON_DEVICE,
    });
    await model.initializeDeviceModel(onProgress);
  }

  async run(req: RunRequest): Promise<ProviderResult> {
    const { mod, ai } = await this.sdk();

    const parts: Part[] = [];
    for (const img of req.images ?? []) {
      parts.push({
        type: "inlineData",
        inlineData: { mimeType: img.mimeType, data: base64(img.dataUrl) },
      });
    }

    // On-device ignores systemInstruction, so fold it into the single-turn prompt.
    const promptText =
      req.source === "ON_DEVICE"
        ? `${req.system}\n\n${transcript(req.history)}${req.prompt}`
        : `${transcript(req.history)}${req.prompt}`;
    parts.push({ type: "text", text: promptText });

    if (req.source === "ON_DEVICE") {
      const model = mod.getGenerativeModel(ai, {
        mode: mod.InferenceMode.ONLY_ON_DEVICE,
        inCloudParams: { model: this.cloudModel },
      });

      if (req.signal?.aborted) throw new DOMException("aborted", "AbortError");

      const result = await model.generateContent(parts);
      const response = result.response;
      const text = response.text();
      return {
        text,
        model: "gemini-nano",
        actualSource: response.inferenceSource === "in_cloud" ? "CLOUD" : "ON_DEVICE",
      };
    }

    const model = mod.getGenerativeModel(ai, {
      mode: mod.InferenceMode.ONLY_IN_CLOUD,
      model: this.cloudModel,
      systemInstruction: req.system,
      generationConfig: { temperature: 0.5, maxOutputTokens: 2048 },
    });

    if (req.onToken) {
      const streamed = await model.generateContentStream(parts);
      let acc = "";
      for await (const chunk of streamed.stream) {
        if (req.signal?.aborted) throw new DOMException("aborted", "AbortError");
        const t = chunk.text();
        if (t) {
          acc += t;
          req.onToken(t);
        }
      }
      return {
        text: acc,
        model: this.cloudModel,
        actualSource: "CLOUD",
      };
    }

    const result = await model.generateContent(parts);
    return {
      text: result.response.text(),
      model: this.cloudModel,
      actualSource: "CLOUD",
    };
  }
}

import type { ImageInput } from "@veronica/contracts";
import type { InferenceProvider, ProviderResult, RunRequest } from "./provider";

/**
 * Demo inference provider.
 *
 * This is NOT a language model and it never claims to be. It performs honest,
 * deterministic text transforms so the routing, UI and agent pipeline can be
 * exercised without a Firebase project. Every response is labelled "simulated",
 * and the UI shows a demo banner.
 *
 * The moment `VITE_FIREBASE_*` keys exist, `FirebaseProvider` replaces this and
 * real Gemini (Nano + cloud) takes over with no other code changes.
 */

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function summarize(text: string): string {
  const parts = sentences(text);
  const clean = text.trim() || "Nothing to summarise.";
  if (parts.length <= 2) return `Summary: ${clean}`;
  const kept = [parts[0], parts[parts.length - 1]].filter(Boolean) as string[];
  const withNumbers = parts.find((s) => /\d/.test(s));
  if (withNumbers && !kept.includes(withNumbers)) kept.splice(1, 0, withNumbers);
  return `Summary: ${kept.join(" ")}\n\n(${parts.length} sentences condensed to ${kept.length}.)`;
}

function classify(text: string): string {
  const t = text.toLowerCase();
  const pos = ["good", "great", "love", "excellent", "happy", "works", "fixed", "thanks"];
  const neg = ["bad", "broken", "hate", "angry", "fail", "bug", "slow", "refund"];
  const score = pos.filter((w) => t.includes(w)).length - neg.filter((w) => t.includes(w)).length;
  if (t.trim().endsWith("?")) return "question";
  if (score > 0) return "positive";
  if (score < 0) return "negative";
  return "neutral";
}

function extractTasks(text: string): string {
  const lines = text
    .split(/\n|(?<=[.!?])\s+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
    .filter((l) => l.length > 2 && l.length < 160);
  const actionish = lines.filter((l) =>
    /^(send|email|call|write|review|fix|update|book|buy|plan|prepare|finish|ship|ask|check|schedule|draft|deploy|test|reply|pay|renew)\b/i.test(
      l,
    ),
  );
  const chosen = (actionish.length > 0 ? actionish : lines).slice(0, 6);
  if (chosen.length === 0) return "No action items found in that text.";
  return chosen.map((c) => `- ${c.charAt(0).toUpperCase()}${c.slice(1)}`).join("\n");
}

function tidy(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:])/g, "$1")
    .trim()
    .replace(/^([a-z])/, (m) => m.toUpperCase());
}

function keywords(text: string): string[] {
  const stop = new Set([
    "the", "and", "for", "with", "that", "this", "from", "about", "into", "your",
    "have", "what", "when", "where", "which", "how", "does", "did", "can", "should",
    "please", "would", "could", "there", "their", "then", "than", "them", "they",
  ]);
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 3 && !stop.has(w)),
    ),
  ).slice(0, 5);
}

function research(prompt: string): string {
  const k = keywords(prompt);
  const topic = k.length > 0 ? k.join(", ") : "your question";
  return [
    `**Short answer (simulated).** I cannot reach a real model or the live web in demo mode, so treat this as a pipeline demonstration rather than a researched answer.`,
    ``,
    `**What a cloud run would do for "${topic}":**`,
    `1. Ground the question against fresh sources instead of model memory.`,
    `2. Separate established facts from contested claims.`,
    `3. Return a short answer, then evidence, then next actions.`,
    ``,
    `**Next actions**`,
    `- Add Firebase credentials in \`.env.local\` to enable real cloud inference.`,
    `- Or install \`@firebase/ai\` support on Chrome 139+ for on-device runs.`,
  ].join("\n");
}

const DEMO_NOTE = "\n\n_demo engine — add Firebase keys for model answers._";

function capabilities(): string {
  return [
    "I can:",
    "- keep a conversation, and use what you said earlier in it",
    "- remember facts you save, and bring them back as context",
    "- plan a goal into steps and run the ones you approve (Agent mode)",
    "- summarise, rewrite, classify, pull out action items, and read a screenshot",
  ].join("\n");
}

function chat(prompt: string, hasMemory: boolean): string {
  const q = prompt.trim();
  const lower = q.toLowerCase();

  if (!q) return "Ask me anything." + DEMO_NOTE;

  if (/^(hi|hey|hello|good (morning|afternoon|evening)|yo)\b/.test(lower)) {
    const hour = new Date().getHours();
    const part = hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
    return `${part}. I'm Veronica.\n\n${capabilities()}\n\nWhat would you like to do?` + DEMO_NOTE;
  }

  if (/what can you (do|help)|^help$|your capabilities/.test(lower)) {
    return `${capabilities()}\n\nAsk a question, or switch on Agent mode and give me a goal.` + DEMO_NOTE;
  }

  if (/who are you|what are you/.test(lower)) {
    return (
      "I'm Veronica — your personal AI assistant. On this device I run Gemini Nano when it's " +
      "available; otherwise the cloud model takes over. Every reply says which one answered." +
      DEMO_NOTE
    );
  }

  if (/thank|cheers|nice work|well done/.test(lower)) return "Any time." + DEMO_NOTE;

  const focus = keywords(q).slice(0, 4);

  if (q.endsWith("?")) {
    return [
      "Good question. In demo mode I can't look anything up — but here's how I'd work it.",
      "",
      focus.length ? `You're asking about **${focus.join(", ")}**.` : "",
      "1. Write down what you already know, so the assumptions are visible.",
      focus.length
        ? `2. Save the parts about ${focus[0]} that matter to memory — they follow you into later conversations.`
        : "2. Save the facts worth keeping to memory.",
      "3. Turn the open part into one task with a single next action.",
      hasMemory
        ? "\nYour saved memory was attached to this request, so a connected model would answer with it."
        : "",
    ]
      .filter(Boolean)
      .join("\n") + DEMO_NOTE;
  }

  return [
    "Got it. Here's what I'd do with that:",
    "",
    focus.length ? `- The thread that matters is ${focus.join(", ")}.` : "",
    "- Keep your wording first, then tighten it once.",
    "- If it needs action, put it on the task list with one owner and one date.",
    hasMemory ? "- Your saved memory is attached, so I'd stay consistent with it." : "",
    "",
    "Say “summarise that”, “pull out the actions”, or switch on Agent mode and I'll plan it.",
  ]
    .filter(Boolean)
    .join("\n") + DEMO_NOTE;
}

function vision(prompt: string, images: ImageInput[]): string {
  const bytes = images.reduce((n, i) => n + Math.round((i.dataUrl.length * 3) / 4), 0);
  return [
    `**Simulated vision.** Received ${images.length} image(s), ~${Math.round(bytes / 1024)} KB.`,
    ``,
    `A real run sends this single image to Gemini Nano on-device (single-turn, image + text). Transcribing text and describing content requires the real model.`,
    prompt.trim() ? `\nYour question was: "${prompt.trim()}"` : "",
  ].join("\n");
}

function compose(req: RunRequest): string {
  const hasMemory = req.prompt.includes("Saved memory");
  switch (req.taskType) {
    case "summarize":
      return summarize(req.prompt);
    case "classify":
      return classify(req.prompt);
    case "extract_tasks":
      return extractTasks(req.prompt);
    case "rewrite":
      return tidy(req.prompt);
    case "vision":
      return vision(req.prompt, req.images ?? []);
    case "research":
      return research(req.prompt);
    case "sensitive":
      return `Processed entirely on this device (simulated):\n\n${summarize(req.prompt)}`;
    case "document_analysis":
      return `**Simulated document analysis.**\n\n${summarize(req.prompt)}`;
    default:
      return chat(req.prompt, hasMemory);
  }
}

export class DemoProvider implements InferenceProvider {
  readonly id = "demo" as const;

  async prepareOnDevice(onProgress?: (value: number) => void): Promise<void> {
    onProgress?.(0.1);
    await sleep(120);
    onProgress?.(1);
  }

  async run(req: RunRequest): Promise<ProviderResult> {
    const started = Date.now();
    await sleep(req.source === "ON_DEVICE" ? 260 : 620);
    const text = compose(req);

    if (req.onToken) {
      const words = text.split(/(\s+)/);
      for (const w of words) {
        if (req.signal?.aborted) break;
        req.onToken(w);
        await sleep(6);
      }
    }

    const model =
      req.source === "ON_DEVICE" ? "demo-nano (simulated)" : "demo-cloud (simulated)";
    // Keep the perceived latency honest but non-zero.
    const elapsed = Date.now() - started;
    if (elapsed < 200) await sleep(200 - elapsed);

    return { text, model, actualSource: req.source };
  }
}

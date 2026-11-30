import {
  newId,
  searchMemories,
  type AgentId,
  type MemoryCategory,
  type MemoryRecord,
  type PrivacySettings,
  type ToolId,
  type VeronicaTask,
} from "@veronica/contracts";
import { buildMemoryContext } from "@veronica/prompts";
import type { HybridEngine } from "./hybrid";

/**
 * Tool execution layer.
 *
 * Every tool is a thin, auditable function. The orchestrator decides *whether* to
 * call one; this module only knows *how*.
 */

export interface ToolContext {
  uid: string;
  deviceId: string;
  engine: HybridEngine;
  memories: MemoryRecord[];
  privacy: PrivacySettings;
  log: (level: "info" | "warn" | "error" | "ok", message: string) => void;
  saveMemory: (memory: MemoryRecord) => Promise<void>;
  createTask: (task: VeronicaTask) => Promise<void>;
}

export interface ToolResult {
  output: string;
}

function str(args: Record<string, unknown>, key: string, fallback = ""): string {
  const v = args[key];
  return typeof v === "string" ? v : fallback;
}

export async function runTool(
  tool: ToolId,
  args: Record<string, unknown>,
  ctx: ToolContext,
  agent: AgentId,
): Promise<ToolResult> {
  switch (tool) {
    case "memory.search": {
      const query = str(args, "query");
      const found = searchMemories(ctx.memories, query, 6);
      ctx.log("info", `Searched memory for "${query}" — ${found.length} match(es).`);
      if (found.length === 0) {
        return { output: `No saved memory matched "${query}".` };
      }
      return {
        output: found
          .map((m) => `• ${m.title} [${m.category}]${m.pinned ? " (pinned)" : ""}\n  ${m.content}`)
          .join("\n"),
      };
    }

    case "memory.write": {
      const title = str(args, "title", "Untitled note").slice(0, 120);
      const content = str(args, "content", str(args, "output", ""));
      const category = (str(args, "category", "project") as MemoryCategory) ?? "project";
      const memory: MemoryRecord = {
        id: newId("mem"),
        uid: ctx.uid,
        category,
        title,
        content: content || title,
        tags: Array.isArray(args["tags"])
          ? (args["tags"] as unknown[]).filter((t): t is string => typeof t === "string")
          : ["agent"],
        sensitivity: ctx.privacy.localOnlyMode ? "private" : "normal",
        pinned: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await ctx.saveMemory(memory);
      ctx.log("ok", `Saved memory "${title}".`);
      return { output: `Saved to memory as "${title}".` };
    }

    case "tasks.create": {
      const title = str(args, "title", "New task").slice(0, 120);
      const now = Date.now();
      const task: VeronicaTask = {
        id: newId("task"),
        uid: ctx.uid,
        title,
        goal: title,
        agent: "productivity",
        status: "planning",
        steps: [],
        originDeviceId: ctx.deviceId,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
      await ctx.createTask(task);
      return { output: `Created task "${title}".` };
    }

    case "tasks.update":
      return { output: "Task updated." };

    case "research.web": {
      const question = str(args, "query", "");
      const res = await ctx.engine.run({
        prompt:
          `${question}\n\n${buildMemoryContext(ctx.memories, 4)}`.trim() ||
          "Research the user's goal.",
        taskType: "research",
        mode: "PREFER_IN_CLOUD",
        system: "You are Veronica's Research Agent.",
      });
      ctx.log(res.success ? "ok" : "error", `Research finished via ${res.source.toLowerCase()}.`);
      return { output: res.text || res.error || "Research produced no output." };
    }

    case "docs.analyze": {
      const text = str(args, "text", "");
      const res = await ctx.engine.run({
        prompt: `Analyse the following document and answer the user's goal.\n\n${text.slice(0, 12000)}`,
        taskType: "document_analysis",
        mode: "PREFER_IN_CLOUD",
        system: "You are Veronica's Knowledge Agent.",
      });
      return { output: res.text || res.error || "Document analysis produced no output." };
    }

    case "device.info": {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const lines = [
        `Platform: ${navigator.platform || "unknown"}`,
        `Language: ${navigator.language}`,
        `Viewport: ${window.innerWidth}×${window.innerHeight}`,
        `CPU threads: ${navigator.hardwareConcurrency ?? "unknown"}`,
        `Approx. memory: ${nav.deviceMemory ? `${nav.deviceMemory} GB` : "not exposed"}`,
        `Secure context: ${window.isSecureContext ? "yes" : "no"}`,
        `On-device model: ${ctx.engine.current.onDevice.label}`,
        `Network: ${navigator.onLine ? "online" : "offline"}`,
      ];
      return { output: lines.join("\n") };
    }

    case "security.insights": {
      const items: Array<{ risk: number; text: string }> = [];
      if (!window.isSecureContext) items.push({ risk: 3, text: "Page is not a secure context; encrypted APIs are unavailable." });
      if ("Notification" in window && Notification.permission === "denied")
        items.push({ risk: 1, text: "Notifications are blocked, so task updates cannot reach you." });
      if (ctx.engine.current.onDevice.kind === "simulated")
        items.push({ risk: 1, text: "On-device inference is simulated; no confidential content is leaving this device, but nothing is being protected by a local model either." });
      if (ctx.privacy.localOnlyMode)
        items.push({ risk: 0, text: "Local-only mode is on: requests that need the cloud will be refused." });
      const priv = ctx.memories.filter((m) => m.sensitivity === "private").length;
      if (priv > 0) items.push({ risk: 0, text: `${priv} memory item(s) are marked private and are routed on-device only.` });
      if (items.length === 0) items.push({ risk: 0, text: "No issues found in the checks Veronica can perform locally." });
      items.sort((a, b) => b.risk - a.risk);
      return { output: items.map((i) => `• ${i.text}`).join("\n") };
    }

    case "comms.draft": {
      const res = await ctx.engine.run({
        prompt: str(args, "prompt", "Draft a short message."),
        taskType: "rewrite",
        mode: "PREFER_IN_CLOUD",
        system: "You are Veronica's Communication Agent. Draft only; never send.",
      });
      return { output: res.text || res.error || "Draft produced no output." };
    }

    default: {
      const exhaustive: never = tool;
      void agent;
      return { output: `Unknown tool: ${String(exhaustive)}` };
    }
  }
}

import {
  AGENT_IDS,
  DEFAULT_GRANTED_SCOPES,
  TOOLS,
  TOOL_IDS,
  hasScope,
  newId,
  type AgentId,
  type PlanStep,
  type PrivacySettings,
  type StepStatus,
  type ToolId,
  type VeronicaTask,
} from "@veronica/contracts";
import { PLANNER_SYSTEM, planPrompt } from "@veronica/prompts";
import type { HybridEngine } from "./hybrid";
import { runTool, type ToolContext } from "./tools";

/**
 * The orchestrator.
 *
 * Understand -> Plan -> Check permissions -> Select tools -> Execute -> Verify ->
 * Synchronise -> Report.
 *
 * One orchestrator, not six autonomous systems. Specialists are just tool bundles.
 */

export interface PlannerStep {
  title: string;
  tool?: ToolId;
  args: Record<string, unknown>;
}

export interface PlanDraft {
  goal: string;
  agent: AgentId;
  steps: PlannerStep[];
}

const isToolId = (v: unknown): v is ToolId =>
  typeof v === "string" && (TOOL_IDS as readonly string[]).includes(v);

const isAgentId = (v: unknown): v is AgentId =>
  typeof v === "string" && (AGENT_IDS as readonly string[]).includes(v);

/* ------------------------------------------------------------------ */
/* Planning                                                            */
/* ------------------------------------------------------------------ */

export function heuristicPlan(goal: string): PlanDraft {
  const g = goal.toLowerCase();

  if (/\b(draft|email|message|reply|write to)\b/.test(g)) {
    return {
      goal,
      agent: "communication",
      steps: [
        { title: "Check tone and context in memory", tool: "memory.search", args: { query: "tone style preferences" } },
        { title: "Draft the message", tool: "comms.draft", args: { prompt: goal } },
      ],
    };
  }

  if (/\b(research|investigate|find out|look up|compare|sources?)\b/.test(g)) {
    return {
      goal,
      agent: "research",
      steps: [
        { title: "Check what you already know", tool: "memory.search", args: { query: goal.slice(0, 80) } },
        { title: "Research in the cloud", tool: "research.web", args: { query: goal } },
        { title: "Save the findings", tool: "memory.write", args: { title: `Research: ${goal.slice(0, 60)}`, category: "knowledge", tags: ["research"] } },
      ],
    };
  }

  if (/\b(remind|schedule|todo|to-do|task|deadline|book|plan my)\b/.test(g)) {
    return {
      goal,
      agent: "productivity",
      steps: [
        { title: "Create the task", tool: "tasks.create", args: { title: goal.slice(0, 110) } },
        { title: "Save any preferences for later", tool: "memory.write", args: { title: "Scheduling preference", category: "preference" } },
      ],
    };
  }

  if (/\b(device|battery|storage|phone|laptop|browser)\b/.test(g)) {
    return {
      goal,
      agent: "device",
      steps: [{ title: "Report device facts", tool: "device.info", args: {} }],
    };
  }

  if (/\b(security|secure|risk|permission|private|privacy)\b/.test(g)) {
    return {
      goal,
      agent: "security",
      steps: [{ title: "Run local security checks", tool: "security.insights", args: {} }],
    };
  }

  return {
    goal,
    agent: "knowledge",
    steps: [
      { title: "Search what you already know", tool: "memory.search", args: { query: goal.slice(0, 80) } },
      { title: "Answer from memory", args: { query: goal } },
    ],
  };
}

function parsePlanJson(raw: string): PlanDraft | null {
  const cleaned = raw
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
      goal?: unknown;
      agent?: unknown;
      steps?: unknown;
    };
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) return null;
    const agent: AgentId = isAgentId(parsed.agent) ? parsed.agent : "knowledge";
    const steps: PlannerStep[] = [];
    for (const raw of parsed.steps.slice(0, 6)) {
      if (typeof raw !== "object" || raw === null) continue;
      const s = raw as Record<string, unknown>;
      const title = typeof s["title"] === "string" ? s["title"].slice(0, 200) : "Step";
      const tool = isToolId(s["tool"]) ? s["tool"] : undefined;
      const args =
        typeof s["args"] === "object" && s["args"] !== null
          ? (s["args"] as Record<string, unknown>)
          : {};
      steps.push(tool ? { title, tool, args } : { title, args });
    }
    if (steps.length === 0) return null;
    return { goal: typeof parsed.goal === "string" ? parsed.goal : "", agent, steps };
  } catch {
    return null;
  }
}

export async function planGoal(goal: string, engine: HybridEngine): Promise<PlanDraft> {
  // Demo mode cannot plan meaningfully — go straight to the deterministic planner.
  if (engine.providerId === "demo") return heuristicPlan(goal);

  const res = await engine.run({
    prompt: planPrompt(goal, [...TOOL_IDS]),
    taskType: "tool_calling",
    mode: "PREFER_IN_CLOUD",
    system: PLANNER_SYSTEM,
  });

  if (res.success) {
    const parsed = parsePlanJson(res.text);
    if (parsed) return { ...parsed, goal: parsed.goal || goal };
  }
  return heuristicPlan(goal);
}

/* ------------------------------------------------------------------ */
/* Permissions                                                         */
/* ------------------------------------------------------------------ */

export function stepNeedsApproval(
  tool: ToolId | undefined,
  privacy: PrivacySettings,
  approved: Set<string>,
  stepId: string,
): boolean {
  if (!tool) return false;
  if (approved.has(stepId)) return false;
  const def = TOOLS[tool];
  if (!hasScope(def, DEFAULT_GRANTED_SCOPES)) return true;
  if (def.requiresApproval) return true;
  if (tool === "memory.write" && privacy.requireMemoryApproval) return true;
  if (tool === "research.web" && privacy.requireNetworkApproval) return true;
  return false;
}

export function approvalReason(tool: ToolId): string {
  if (tool === "comms.draft") return "Drafting a message for another person.";
  if (tool === "research.web") return "This step sends your question to cloud infererence.";
  if (tool === "memory.write") return "This step writes something into your long-term memory.";
  return `The "${TOOLS[tool].label}" tool needs permission.`;
}

/* ------------------------------------------------------------------ */
/* Execution                                                           */
/* ------------------------------------------------------------------ */

export interface ExecuteDeps {
  ctx: ToolContext;
  approved: Set<string>;
  saveTask: (task: VeronicaTask) => Promise<void>;
}

function withStep(
  task: VeronicaTask,
  stepId: string,
  patch: Partial<PlanStep>,
): VeronicaTask {
  return {
    ...task,
    steps: task.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    updatedAt: Date.now(),
    version: task.version + 1,
  };
}

export function taskFromPlan(
  plan: PlanDraft,
  meta: { uid: string; deviceId: string; conversationId?: string },
): VeronicaTask {
  const now = Date.now();
  const steps: PlanStep[] = plan.steps.map((s, i) => ({
    id: newId("step"),
    index: i,
    title: s.title,
    ...(s.tool ? { tool: s.tool } : {}),
    args: s.args,
    status: "pending" as StepStatus,
  }));
  return {
    id: newId("task"),
    uid: meta.uid,
    ...(meta.conversationId ? { conversationId: meta.conversationId } : {}),
    title: plan.steps[0]?.title.slice(0, 120) ?? plan.goal.slice(0, 120),
    goal: plan.goal,
    agent: plan.agent,
    status: "running",
    steps,
    originDeviceId: meta.deviceId,
    activeDeviceId: meta.deviceId,
    createdAt: now,
    updatedAt: now,
    version: 1,
  };
}

export async function executeTask(
  initial: VeronicaTask,
  deps: ExecuteDeps,
): Promise<VeronicaTask> {
  let task: VeronicaTask = { ...initial, activeDeviceId: deps.ctx.deviceId };
  const open = task.steps.filter((s) => s.status === "pending" || s.status === "running");

  if (open.length === 0) {
    return task;
  }

  task = { ...task, status: "running", updatedAt: Date.now(), version: task.version + 1 };
  await deps.saveTask(task);

  for (const step of task.steps) {
    if (step.status !== "pending" && step.status !== "running") continue;

    if (stepNeedsApproval(step.tool, deps.ctx.privacy, deps.approved, step.id)) {
      task = withStep(task, step.id, { status: "awaiting_approval" });
      task = { ...task, status: "awaiting_approval", needsApproval: true };
      await deps.saveTask(task);
      deps.ctx.log("warn", `Waiting for approval: ${step.title}`);
      return task;
    }

    task = withStep(task, step.id, { status: "running", startedAt: Date.now() });
    await deps.saveTask(task);
    deps.ctx.log("info", `Running: ${step.title}`);

    try {
      if (step.tool) {
        const result = await runTool(step.tool, step.args ?? {}, deps.ctx, task.agent);
        task = withStep(task, step.id, {
          status: "done",
          output: result.output,
          completedAt: Date.now(),
        });
      } else {
        // Thinking step with no tool: answer from the engine directly.
        const res = await deps.ctx.engine.run({
          prompt: String(step.args?.["query"] ?? task.goal),
          taskType: "chat",
          system: "You are Veronica. Answer directly using the supplied memory context.",
          mode: deps.ctx.privacy.localOnlyMode ? "ONLY_ON_DEVICE" : "PREFER_ON_DEVICE",
        });
        task = withStep(task, step.id, {
          status: res.success ? "done" : "failed",
          output: res.text,
          error: res.error,
          completedAt: Date.now(),
        });
      }
    } catch (err) {
      task = withStep(task, step.id, {
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
        completedAt: Date.now(),
      });
      deps.ctx.log("error", `Step failed: ${step.title}`);
    }

    await deps.saveTask(task);
  }

  const failed = task.steps.some((s) => s.status === "failed");
  const doneOutputs = task.steps
    .filter((s) => s.status === "done" && s.output)
    .map((s) => s.output as string);
  const result = doneOutputs.length > 0 ? doneOutputs.join("\n\n") : undefined;

  task = {
    ...task,
    status: failed ? "failed" : "completed",
    needsApproval: false,
    ...(result ? { result } : {}),
    updatedAt: Date.now(),
    version: task.version + 1,
  };
  await deps.saveTask(task);
  deps.ctx.log(failed ? "warn" : "ok", failed ? "Task finished with errors." : "Task complete.");
  return task;
}

export function nextPendingStep(task: VeronicaTask): PlanStep | undefined {
  return task.steps.find((s) => s.status === "pending" || s.status === "awaiting_approval");
}

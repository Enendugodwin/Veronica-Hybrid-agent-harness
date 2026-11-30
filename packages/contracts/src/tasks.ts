import { z } from "zod";
import type { AgentId, ToolId } from "./agents";

/**
 * Task contracts — the thing that makes Veronica feel like one app across devices.
 *
 * A task is NOT a chat message. It carries the plan, the per-step status, and the
 * device currently driving it, so Android can pick up a Web task mid-flight.
 */

export const TASK_STATUSES = [
  "draft",
  "planning",
  "awaiting_approval",
  "running",
  "paused",
  "completed",
  "failed",
  "cancelled",
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const STEP_STATUSES = [
  "pending",
  "running",
  "awaiting_approval",
  "done",
  "failed",
  "skipped",
] as const;

export type StepStatus = (typeof STEP_STATUSES)[number];

export interface PlanStep {
  id: string;
  index: number;
  title: string;
  tool?: ToolId;
  args?: Record<string, unknown>;
  status: StepStatus;
  output?: string;
  error?: string;
  startedAt?: number;
  completedAt?: number;
}

export interface VeronicaTask {
  id: string;
  uid: string;
  conversationId?: string;
  title: string;
  goal: string;
  agent: AgentId;
  status: TaskStatus;
  steps: PlanStep[];
  result?: string;
  /** Device that created the task. */
  originDeviceId: string;
  /** Device currently working on it, if any. Used for handoff UI. */
  activeDeviceId?: string;
  needsApproval?: boolean;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export const planStepSchema = z.object({
  id: z.string().min(1).max(128),
  index: z.number().int().nonnegative(),
  title: z.string().min(1).max(300),
  tool: z.string().max(64).optional(),
  args: z.unknown().optional(),
  status: z.enum(STEP_STATUSES),
  output: z.string().max(20_000).optional(),
  error: z.string().max(2000).optional(),
  startedAt: z.number().int().nonnegative().optional(),
  completedAt: z.number().int().nonnegative().optional(),
});

export const taskSchema = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  conversationId: z.string().max(128).optional(),
  title: z.string().min(1).max(200),
  goal: z.string().min(1).max(4000),
  agent: z.string().min(1).max(64),
  status: z.enum(TASK_STATUSES),
  steps: z.array(planStepSchema).max(40),
  result: z.string().max(40_000).optional(),
  originDeviceId: z.string().min(1).max(128),
  activeDeviceId: z.string().max(128).optional(),
  needsApproval: z.boolean().optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  version: z.number().int().nonnegative(),
});

export function taskProgress(task: VeronicaTask): {
  done: number;
  total: number;
  percent: number;
} {
  const total = task.steps.length;
  const done = task.steps.filter((s) => s.status === "done" || s.status === "skipped").length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export function isTerminal(status: TaskStatus): boolean {
  return status === "completed" || status === "failed" || status === "cancelled";
}

/**
 * Conflict resolution for cross-device writes.
 *
 * Firestore transactions usually make this moot, but offline queues can replay two
 * divergent edits. Rule: a terminal status always wins; otherwise the higher
 * `version` wins; ties break on the newer `updatedAt`, then by device id for
 * determinism. Never silently drop the loser — the caller logs it.
 */
export function resolveTaskConflict(
  local: VeronicaTask,
  remote: VeronicaTask,
): VeronicaTask {
  if (isTerminal(local.status) !== isTerminal(remote.status)) {
    return isTerminal(local.status) ? local : remote;
  }
  if (local.version !== remote.version) {
    return local.version > remote.version ? local : remote;
  }
  if (local.updatedAt !== remote.updatedAt) {
    return local.updatedAt > remote.updatedAt ? local : remote;
  }
  return local.originDeviceId <= remote.originDeviceId ? local : remote;
}

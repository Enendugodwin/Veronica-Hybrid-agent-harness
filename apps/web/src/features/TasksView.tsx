import { useState } from "react";
import { taskProgress, type PlanStep, type VeronicaTask } from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { relativeTime } from "@/lib/format";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Panel,
  Progress,
  SectionTitle,
  Spinner,
  cx,
} from "@/components/ui";
import { IconCheck, IconClose, IconSpark, IconTasks } from "@/components/icons";

const STATUS_TONE: Record<string, "neutral" | "ok" | "warn" | "danger" | "violet" | "cyan"> = {
  draft: "neutral",
  planning: "cyan",
  running: "violet",
  awaiting_approval: "warn",
  paused: "warn",
  completed: "ok",
  failed: "danger",
  cancelled: "neutral",
};

function StepRow({ step }: { step: PlanStep }) {
  const [open, setOpen] = useState(false);
  const done = step.status === "done";
  const failed = step.status === "failed";

  return (
    <li className="border-t border-white/5 py-2 first:border-0">
      <button
        className="flex w-full items-start gap-2 text-left"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span
          className={cx(
            "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px]",
            done && "border-lime-signal/40 bg-lime-signal/15 text-lime-signal",
            failed && "border-rose-danger/40 bg-rose-danger/15 text-rose-danger",
            step.status === "running" && "border-violet-glow/50 bg-violet-glow/15 text-violet-glow",
            step.status === "awaiting_approval" && "border-amber-warn/40 bg-amber-warn/15 text-amber-warn",
            step.status === "pending" && "border-white/15 text-mist-500",
            step.status === "skipped" && "border-white/10 text-mist-600",
          )}
        >
          {done ? "✓" : failed ? "✕" : step.status === "running" ? "•" : step.index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cx(
              "block text-[13px]",
              done ? "text-mist-300" : failed ? "text-rose-danger" : "text-mist-200",
            )}
          >
            {step.title}
          </span>
          <span className="font-mono text-[10px] text-mist-500">
            {step.tool ?? "reasoning"} · {step.status.replaceAll("_", " ")}
          </span>
        </span>
        {step.output || step.error ? (
          <span className="font-mono text-[10px] text-mist-600">{open ? "−" : "+"}</span>
        ) : null}
      </button>

      {open && (step.output || step.error) ? (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-white/8 bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-mist-300 whitespace-pre-wrap">
          {step.error ? <span className="text-rose-danger">{step.error}</span> : step.output}
        </div>
      ) : null}
    </li>
  );
}

function TaskCard({ task }: { task: VeronicaTask }) {
  const { approveStep, skipStep, cancelTask, busy } = useVeronica();
  const progress = taskProgress(task);
  const awaiting = task.steps.find((s) => s.status === "awaiting_approval");
  const active = ["planning", "running", "awaiting_approval", "paused"].includes(task.status);

  return (
    <Panel className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-mist-100">{task.title}</h3>
          <p className="mt-0.5 font-mono text-[10px] text-mist-500">
            {task.agent} agent · {relativeTime(task.updatedAt)} · {progress.done}/{progress.total} steps
          </p>
        </div>
        <Badge tone={STATUS_TONE[task.status] ?? "neutral"}>
          {task.status.replaceAll("_", " ")}
        </Badge>
      </div>

      <div className="mt-3">
        <Progress value={progress.percent} />
      </div>

      <ol className="mt-2">
        {task.steps.map((s) => (
          <StepRow key={s.id} step={s} />
        ))}
      </ol>

      {task.result ? (
        <p className="mt-2 line-clamp-3 rounded-lg border border-white/8 bg-white/[0.02] p-2.5 text-xs text-mist-300">
          {task.result}
        </p>
      ) : null}

      {awaiting ? (
        <div className="mt-3 flex flex-wrap gap-2 rounded-lg border border-amber-warn/25 bg-amber-warn/[0.06] p-2.5">
          <p className="w-full text-xs text-amber-warn">
            Waiting for approval: {awaiting.title}
          </p>
          <Button
            variant="primary"
            className="py-1 text-xs"
            disabled={busy}
            onClick={() => void approveStep(task.id, awaiting.id)}
          >
            <IconCheck className="h-3.5 w-3.5" /> Approve
          </Button>
          <Button
            variant="ghost"
            className="py-1 text-xs"
            disabled={busy}
            onClick={() => void skipStep(task.id, awaiting.id)}
          >
            Skip
          </Button>
        </div>
      ) : null}

      {active ? (
        <div className="mt-3 flex justify-end">
          <Button
            variant="quiet"
            className="py-1 text-xs"
            onClick={() => void cancelTask(task.id)}
          >
            <IconClose className="h-3.5 w-3.5" /> Cancel
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

export function TasksView() {
  const { tasks, runGoal, busy } = useVeronica();
  const [goal, setGoal] = useState("");

  const active = tasks.filter((t) =>
    ["planning", "running", "awaiting_approval", "paused"].includes(t.status),
  );
  const finished = tasks.filter(
    (t) => !["planning", "running", "awaiting_approval", "paused"].includes(t.status),
  );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <Panel className="p-4">
          <SectionTitle hint="Veronica plans, checks permissions, runs tools, then verifies.">
            Give Veronica a goal
          </SectionTitle>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!goal.trim() || busy) return;
              void runGoal(goal.trim());
              setGoal("");
            }}
          >
            <Input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Research post-quantum TLS and save the findings"
              aria-label="Goal"
            />
            <Button variant="primary" type="submit" disabled={!goal.trim() || busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <IconSpark className="h-4 w-4" />}
              Plan & run
            </Button>
          </form>
        </Panel>

        <div>
          <SectionTitle
            hint={
              active.length > 0
                ? `${active.length} task${active.length === 1 ? "" : "s"} in flight — visible on every device.`
                : undefined
            }
          >
            Active
          </SectionTitle>
          {active.length === 0 ? (
            <EmptyState
              icon={<IconTasks className="h-7 w-7" />}
              title="No active tasks"
              body="Tasks carry their plan and step state, so you can start one here and continue it on your phone."
            />
          ) : (
            <div className="space-y-3">
              {active.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          )}
        </div>

        {finished.length > 0 ? (
          <div>
            <SectionTitle>History</SectionTitle>
            <div className="space-y-3">
              {finished.slice(0, 12).map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

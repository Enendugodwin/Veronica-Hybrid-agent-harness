import { isLive, taskProgress } from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { relativeTime } from "@/lib/format";
import { Badge, Button, Panel, Progress, SectionTitle, StatusDot, cx } from "@/components/ui";
import {
  IconChip,
  IconCloud,
  IconDevices,
  IconMemory,
  IconResearch,
  IconSpark,
  IconTasks,
} from "@/components/icons";
import type { NavKey } from "@/components/Sidebar";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Late night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function Stat({
  label,
  value,
  hint,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "neutral" | "ok" | "violet" | "cyan";
  icon: React.ReactNode;
}) {
  const ring: Record<string, string> = {
    neutral: "text-mist-300",
    ok: "text-lime-signal",
    violet: "text-violet-glow",
    cyan: "text-cyan-signal",
  };
  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between">
        <span className="meta">{label}</span>
        <span className={ring[tone]}>{icon}</span>
      </div>
      <div className="mt-2 truncate text-lg font-semibold tracking-tight">{value}</div>
      <div className="mt-0.5 line-clamp-2 text-xs text-mist-400">{hint}</div>
    </Panel>
  );
}

export function HomeView({ onNavigate }: { onNavigate: (k: NavKey) => void }) {
  const {
    session,
    availability,
    prefs,
    privacy,
    devices,
    tasks,
    memories,
    backend,
    runGoal,
    busy,
    log,
  } = useVeronica();

  const live = devices.filter((d) => isLive(d));
  const openTasks = tasks.filter((t) =>
    ["planning", "running", "awaiting_approval", "paused"].includes(t.status),
  );
  const privateMemories = memories.filter((m) => m.sensitivity === "private").length;

  const sourceLabel = privacy.localOnlyMode
    ? "Local-only"
    : availability.onDevice.kind === "simulated"
      ? "Simulated local"
      : availability.onDevice.available
        ? "Gemini Nano"
        : availability.cloud.available
          ? "Cloud Gemini"
          : "Offline";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="meta">{greeting()}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            <span className="gradient-text">{session?.displayName ?? "there"}</span>, Veronica is
            ready.
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-mist-400">
            One assistant, one memory, one task list — across this browser and your Android phone.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Inference"
            value={sourceLabel}
            hint={
              availability.onDevice.available
                ? availability.onDevice.detail
                : privacy.localOnlyMode
                  ? "Cloud-requiring requests will be refused."
                  : `${prefs.defaultMode.replaceAll("_", " ").toLowerCase()} · cloud fallback available`
            }
            tone={privacy.localOnlyMode ? "ok" : "violet"}
            icon={<IconChip className="h-4 w-4" />}
          />
          <Stat
            label="Sync"
            value={`${devices.length} device${devices.length === 1 ? "" : "s"}`}
            hint={
              backend.kind === "firestore"
                ? `${live.length} live now · Firestore realtime`
                : "Local demo store (no cloud sync)"
            }
            tone={backend.kind === "firestore" ? "cyan" : "neutral"}
            icon={<IconDevices className="h-4 w-4" />}
          />
          <Stat
            label="Tasks"
            value={`${openTasks.length} open`}
            hint={
              openTasks[0]
                ? `${openTasks[0].title} · ${taskProgress(openTasks[0]).percent}%`
                : "Nothing running. Give Veronica a goal."
            }
            tone="neutral"
            icon={<IconTasks className="h-4 w-4" />}
          />
          <Stat
            label="Memory"
            value={`${memories.length} items`}
            hint={`${privateMemories} private · you control every entry`}
            tone="neutral"
            icon={<IconMemory className="h-4 w-4" />}
          />
        </div>

        <div>
          <SectionTitle hint="Each of these runs the full agent loop: plan, permissions, tools, verify.">
            Start something
          </SectionTitle>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Button
              variant="ghost"
              className="justify-start py-3"
              onClick={() => onNavigate("research")}
            >
              <IconResearch className="h-4 w-4 text-cyan-signal" /> Research a topic
            </Button>
            <Button
              variant="ghost"
              className="justify-start py-3"
              disabled={busy}
              onClick={() => {
                void runGoal("Plan my day and list the three most important tasks");
                onNavigate("tasks");
              }}
            >
              <IconSpark className="h-4 w-4 text-violet-glow" /> Plan my day
            </Button>
            <Button
              variant="ghost"
              className="justify-start py-3"
              onClick={() => onNavigate("assistant")}
            >
              <IconCloud className="h-4 w-4 text-mist-300" /> Summarise something
            </Button>
            <Button
              variant="ghost"
              className="justify-start py-3"
              disabled={busy}
              onClick={() => {
                void runGoal("Review my security posture and permissions");
                onNavigate("tasks");
              }}
            >
              <IconChip className="h-4 w-4 text-amber-warn" /> Security check
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <SectionTitle
              action={
                <Button variant="quiet" className="py-1 text-xs" onClick={() => onNavigate("tasks")}>
                  All tasks
                </Button>
              }
            >
              In flight
            </SectionTitle>
            {openTasks.length === 0 ? (
              <Panel quiet className="p-4 text-sm text-mist-400">
                No active tasks. Turn on Agent mode in the assistant, or pick a quick action above.
              </Panel>
            ) : (
              <div className="space-y-2">
                {openTasks.slice(0, 3).map((t) => {
                  const p = taskProgress(t);
                  return (
                    <Panel key={t.id} quiet className="p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm text-mist-100">{t.title}</span>
                        <Badge tone={t.status === "awaiting_approval" ? "warn" : "violet"}>
                          {t.status.replaceAll("_", " ")}
                        </Badge>
                      </div>
                      <div className="mt-2">
                        <Progress value={p.percent} />
                      </div>
                      <p className="mt-1.5 font-mono text-[10px] text-mist-500">
                        {p.done}/{p.total} steps · {t.agent}
                      </p>
                    </Panel>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <SectionTitle hint="Routing decisions, agent steps and sync events.">Activity</SectionTitle>
            <Panel quiet className="divide-y divide-white/5">
              {log.length === 0 ? (
                <p className="p-4 text-sm text-mist-400">Nothing yet.</p>
              ) : (
                log
                  .slice(-6)
                  .reverse()
                  .map((e) => (
                    <div key={e.id} className="flex items-start gap-2 px-3.5 py-2">
                      <span
                        className={cx(
                          "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                          e.level === "error" && "bg-rose-danger",
                          e.level === "warn" && "bg-amber-warn",
                          e.level === "ok" && "bg-lime-signal",
                          e.level === "info" && "bg-cyan-signal",
                          e.level === "debug" && "bg-mist-500",
                        )}
                      />
                      <span className="min-w-0 flex-1 text-xs text-mist-300">{e.message}</span>
                      <span className="shrink-0 font-mono text-[10px] text-mist-600">
                        {relativeTime(e.at)}
                      </span>
                    </div>
                  ))
              )}
            </Panel>
          </div>
        </div>

        <Panel quiet className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-mist-400">
            <StatusDot live={backend.kind === "firestore"} />
            {backend.kind === "firestore"
              ? "Connected to Firestore — tasks continue on your other devices."
              : "Local demo store — connect Firebase to sync across devices."}
          </div>
          <Button variant="quiet" className="py-1 text-xs" onClick={() => onNavigate("settings")}>
            Privacy & data
          </Button>
        </Panel>
      </div>
    </div>
  );
}

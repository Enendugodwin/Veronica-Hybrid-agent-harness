import { useState } from "react";
import { useVeronica, type LogLevel } from "@/state/VeronicaContext";
import { clockTime } from "@/lib/format";
import { cx } from "./ui";
import { IconClose } from "./icons";

const LEVELS: Array<{ key: LogLevel; label: string; className: string }> = [
  { key: "debug", label: "DBG", className: "text-mist-500" },
  { key: "info", label: "INF", className: "text-cyan-signal" },
  { key: "ok", label: "OK", className: "text-lime-signal" },
  { key: "warn", label: "WRN", className: "text-amber-warn" },
  { key: "error", label: "ERR", className: "text-rose-danger" },
];

export function ActivityDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { log } = useVeronica();
  const [enabled, setEnabled] = useState<Set<LogLevel>>(
    () => new Set(LEVELS.map((l) => l.key)),
  );

  const counts = new Map<LogLevel, number>();
  for (const e of log) counts.set(e.level, (counts.get(e.level) ?? 0) + 1);

  const rows = log.filter((e) => enabled.has(e.level)).slice(-120);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40">
      <button
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Close activity"
      />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-ink-900/95 backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Activity</h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">
              routing · agents · sync
            </p>
          </div>
          <button className="btn-quiet px-2 py-1" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-white/8 px-4 py-2">
          {LEVELS.map((l) => (
            <button
              key={l.key}
              onClick={() =>
                setEnabled((prev) => {
                  const next = new Set(prev);
                  if (next.has(l.key)) next.delete(l.key);
                  else next.add(l.key);
                  return next;
                })
              }
              className={cx(
                "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                enabled.has(l.key)
                  ? "border-white/15 bg-white/[0.06] " + l.className
                  : "border-white/5 text-mist-600",
              )}
            >
              {l.label} {counts.get(l.key) ?? 0}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 font-mono text-[11px]">
          {rows.length === 0 ? (
            <p className="px-2 py-6 text-center text-mist-500">No activity yet.</p>
          ) : (
            rows.map((e) => {
              const meta = LEVELS.find((l) => l.key === e.level);
              return (
                <div
                  key={e.id}
                  className="flex gap-2 rounded px-2 py-1 hover:bg-white/[0.03]"
                >
                  <span className="shrink-0 text-mist-600">{clockTime(e.at)}</span>
                  <span className={cx("w-8 shrink-0", meta?.className)}>{meta?.label}</span>
                  <span className="min-w-0 break-words text-mist-300">{e.message}</span>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

export function ToastHost() {
  const { toasts, dismissToast } = useVeronica();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={cx(
            "animate-rise flex items-start gap-2 rounded-xl border px-3 py-2 text-sm shadow-xl backdrop-blur-xl",
            t.kind === "success" && "border-lime-signal/30 bg-lime-signal/10 text-lime-signal",
            t.kind === "error" && "border-rose-danger/30 bg-rose-danger/10 text-rose-danger",
            t.kind === "info" && "border-white/15 bg-ink-800/90 text-mist-200",
          )}
        >
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismissToast(t.id)} aria-label="Dismiss">
            <IconClose className="h-3.5 w-3.5 opacity-70" />
          </button>
        </div>
      ))}
    </div>
  );
}

import { isLive } from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { relativeTime } from "@/lib/format";
import { Badge, Panel, SectionTitle, StatusDot } from "@/components/ui";
import { IconChip, IconDevices } from "@/components/icons";

const CAPABILITY_LABELS: Array<{ key: keyof import("@veronica/contracts").DeviceCapabilities; label: string }> = [
  { key: "onDeviceAI", label: "on-device AI" },
  { key: "camera", label: "camera" },
  { key: "microphone", label: "microphone" },
  { key: "notifications", label: "notifications" },
  { key: "offlineQueue", label: "offline queue" },
];

export function DevicesView() {
  const { devices, deviceId, backend } = useVeronica();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <SectionTitle hint="Every signed-in client registers here. Tasks can be picked up by any of them.">
          Devices
        </SectionTitle>

        {backend.kind === "local" ? (
          <Panel className="border-amber-warn/25 bg-amber-warn/[0.06] p-3.5 text-xs text-mist-300">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-amber-warn">
              demo mode
            </span>
            <span className="ml-2">
              Cross-device sync needs Firestore. This list only shows the current browser until
              Firebase credentials are configured.
            </span>
          </Panel>
        ) : null}

        <div className="space-y-3">
          {devices.length === 0 ? (
            <Panel quiet className="p-8 text-center text-sm text-mist-400">
              <IconDevices className="mx-auto h-7 w-7 text-mist-500" />
              <p className="mt-2">No devices registered yet.</p>
            </Panel>
          ) : (
            devices.map((d) => {
              const live = isLive(d);
              const isThis = d.id === deviceId;
              return (
                <Panel key={d.id} className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusDot live={live} />
                        <h3 className="truncate text-sm font-semibold text-mist-100">{d.name}</h3>
                        {isThis ? <Badge tone="violet">this device</Badge> : null}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-mist-500">
                        {d.platform} · {d.environment} · v{d.appVersion}
                      </p>
                    </div>
                    <div className="text-right font-mono text-[10px] text-mist-500">
                      <div>{live ? "live now" : relativeTime(d.lastActiveAt)}</div>
                      <div className="text-mist-600">registered {relativeTime(d.registeredAt)}</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {CAPABILITY_LABELS.map(({ key, label }) => (
                      <span
                        key={key}
                        className={
                          d.capabilities[key]
                            ? "chip border-lime-signal/25 text-lime-signal"
                            : "chip text-mist-600 line-through"
                        }
                        title={d.capabilities[key] ? "Available" : "Not available"}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </Panel>
              );
            })
          )}
        </div>

        <Panel quiet className="p-4">
          <div className="flex items-center gap-2">
            <IconChip className="h-4 w-4 text-violet-glow" />
            <h3 className="text-sm font-semibold">How handoff works</h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-mist-400">
            Start a task in the browser. Its plan, step status and results are written to the
            shared task document, not just the chat. When the Android client opens, it subscribes
            to the same document, sees the active step, and can continue it — with the same
            approval gates.
          </p>
        </Panel>
      </div>
    </div>
  );
}

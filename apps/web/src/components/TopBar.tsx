import {
  INFERENCE_MODES,
  describeMode,
  describeSource,
  type InferenceMode,
} from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { Badge, Button, cx } from "./ui";
import { IconActivity, IconChip, IconCloud, IconDownload } from "./icons";

/**
 * Top bar: the single place that answers "where is my AI running right now?".
 * The mode selector writes the user's preference; the badge reports measured reality.
 */
export function TopBar({
  title,
  subtitle,
  onToggleActivity,
  activityOpen,
}: {
  title: string;
  subtitle?: string;
  onToggleActivity: () => void;
  activityOpen: boolean;
}) {
  const {
    prefs,
    privacy,
    updatePrefs,
    availability,
    prepareOnDevice,
    downloadProgress,
    probe,
  } = useVeronica();

  const onDevice = availability.onDevice;

  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-white/8 px-4 py-3 md:px-6">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[15px] font-semibold tracking-tight">{title}</h1>
        {subtitle ? <p className="truncate text-xs text-mist-400">{subtitle}</p> : null}
      </div>

      <div className="flex items-center gap-2">
        {privacy.localOnlyMode ? (
          <Badge tone="ok">
            <IconChip className="h-3.5 w-3.5" /> Local-only
          </Badge>
        ) : (
          <label className="relative">
            <span className="sr-only">Inference mode</span>
            <select
              className="field w-[168px] appearance-none py-1.5 pr-8 text-xs"
              value={prefs.defaultMode}
              onChange={(e) =>
                void updatePrefs({ defaultMode: e.target.value as InferenceMode })
              }
            >
              {INFERENCE_MODES.map((m) => (
                <option key={m} value={m}>
                  {describeMode(m)}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-mist-500">
              ▾
            </span>
          </label>
        )}

        <StatusBadge availability={availability} />

        {onDevice.downloadRequired ? (
          <Button
            variant="primary"
            className="py-1.5 text-xs"
            onClick={() => void prepareOnDevice()}
            disabled={downloadProgress !== null}
          >
            <IconDownload className="h-3.5 w-3.5" />
            {downloadProgress !== null
              ? `Downloading ${Math.round(downloadProgress * 100)}%`
              : "Enable on-device"}
          </Button>
        ) : (
          <Button variant="quiet" className="px-2 py-1.5" onClick={() => void probe()} title="Re-probe device">
            <IconActivity className="h-4 w-4" />
          </Button>
        )}

        <Button
          variant={activityOpen ? "ghost" : "quiet"}
          className="px-2 py-1.5"
          onClick={onToggleActivity}
          aria-pressed={activityOpen}
          title="Activity log"
        >
          <IconActivity className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

function StatusBadge({
  availability,
}: {
  availability: ReturnType<typeof useVeronica>["availability"];
}) {
  const onDevice = availability.onDevice;
  const tone =
    onDevice.kind === "simulated" ? "violet" : onDevice.available ? "ok" : "warn";
  const label =
    onDevice.kind === "simulated"
      ? "Simulated local"
      : onDevice.available
        ? describeSource("ON_DEVICE")
        : availability.cloud.available
          ? "Cloud only"
          : "Offline";

  return (
    <span
      className={cx(
        "hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] sm:inline-flex",
        tone === "ok" && "border-lime-signal/25 bg-lime-signal/10 text-lime-signal",
        tone === "warn" && "border-amber-warn/25 bg-amber-warn/10 text-amber-warn",
        tone === "violet" && "border-violet-glow/30 bg-violet-glow/10 text-violet-glow",
      )}
      title={onDevice.detail}
    >
      {onDevice.available ? (
        <IconChip className="h-3.5 w-3.5" />
      ) : (
        <IconCloud className="h-3.5 w-3.5" />
      )}
      {label}
    </span>
  );
}

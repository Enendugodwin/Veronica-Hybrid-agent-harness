import { useState } from "react";
import {
  INFERENCE_MODES,
  describeMode,
  describeSource,
  type InferenceMode,
} from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { APP_VERSION, environmentLabel } from "@/lib/platform";
import { LocalBackend } from "@/data";
import { Badge, Button, Panel, SectionTitle, Toggle, cx } from "@/components/ui";
import { IconAlert, IconCheck, IconDownload, IconLogout, IconTrash } from "@/components/icons";

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 py-3 first:border-0 first:pt-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-mist-100">{label}</div>
        {hint ? <div className="mt-0.5 text-xs leading-relaxed text-mist-400">{hint}</div> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsView() {
  const {
    prefs,
    privacy,
    updatePrefs,
    updatePrivacy,
    backend,
    availability,
    engine,
    conversations,
    tasks,
    memories,
    devices,
    session,
    signOut,
    pushToast,
  } = useVeronica();

  const [confirmWipe, setConfirmWipe] = useState(false);

  function exportData() {
    if (!session) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      uid: session.uid,
      profile: { displayName: session.displayName, email: session.email },
      preferences: prefs,
      privacy,
      conversations,
      tasks,
      memories,
      devices,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veronica-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Export downloaded", "success");
  }

  async function wipe() {
    if (!session) return;
    if (backend instanceof LocalBackend) {
      await backend.wipe(session.uid);
      pushToast("Local data cleared", "success");
    }
    setConfirmWipe(false);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5 md:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <Panel className="p-4">
          <SectionTitle hint="How Veronica chooses between Gemini Nano and cloud Gemini.">
            AI preferences
          </SectionTitle>

          <Row
            label="Default inference mode"
            hint="Prefer on-device for speed and privacy; Veronica falls back to cloud and tells you when it does."
          >
            <select
              className="field w-[190px] py-1.5 text-xs"
              value={privacy.localOnlyMode ? "ONLY_ON_DEVICE" : prefs.defaultMode}
              disabled={privacy.localOnlyMode}
              onChange={(e) => void updatePrefs({ defaultMode: e.target.value as InferenceMode })}
            >
              {INFERENCE_MODES.map((m) => (
                <option key={m} value={m}>
                  {describeMode(m)}
                </option>
              ))}
            </select>
          </Row>

          <Row label="Cloud model" hint="Used by Firebase AI Logic when a request is routed to the cloud.">
            <input
              className="field w-[190px] py-1.5 font-mono text-xs"
              value={prefs.cloudModel}
              onChange={(e) => void updatePrefs({ cloudModel: e.target.value })}
            />
          </Row>

          <Row label="Stream responses" hint="Stream tokens into the conversation as they arrive.">
            <Toggle
              checked={prefs.streamingEnabled}
              onChange={(v) => void updatePrefs({ streamingEnabled: v })}
              label=""
            />
          </Row>

          <Row label="Show inference source" hint="Label every answer with on-device or cloud, plus the reason.">
            <Toggle
              checked={prefs.showInferenceSource}
              onChange={(v) => void updatePrefs({ showInferenceSource: v })}
              label=""
            />
          </Row>
        </Panel>

        <Panel className="p-4">
          <SectionTitle hint="These are promises, not suggestions — they are enforced in the router.">
            Privacy
          </SectionTitle>

          <Row
            label="Local-only mode"
            hint="Forces on-device inference. Requests that physically need the cloud are refused with an explanation instead of being sent."
          >
            <Toggle
              checked={privacy.localOnlyMode}
              onChange={(v) => void updatePrivacy({ localOnlyMode: v })}
              label=""
            />
          </Row>

          <Row
            label="Approve memory writes"
            hint="Veronica asks before saving anything to long-term memory during an agent run."
          >
            <Toggle
              checked={privacy.requireMemoryApproval}
              onChange={(v) => void updatePrivacy({ requireMemoryApproval: v })}
              label=""
            />
          </Row>

          <Row
            label="Approve network steps"
            hint="Every agent step that leaves the device must be approved first."
          >
            <Toggle
              checked={privacy.requireNetworkApproval}
              onChange={(v) => void updatePrivacy({ requireNetworkApproval: v })}
              label=""
            />
          </Row>
        </Panel>

        <Panel className="p-4">
          <SectionTitle hint="Your data, your exit.">Data</SectionTitle>

          <Row label="Export everything" hint="Conversations, tasks, memory, devices and settings as JSON.">
            <Button variant="ghost" className="py-1.5 text-xs" onClick={exportData}>
              <IconDownload className="h-3.5 w-3.5" /> Export
            </Button>
          </Row>

          <Row
            label="Delete local data"
            hint={
              backend.kind === "local"
                ? "Clears everything this browser stored. There is no server copy in demo mode."
                : "Firestore data is deleted per-conversation and per-memory from their views."
            }
          >
            {confirmWipe ? (
              <div className="flex gap-2">
                <Button variant="danger" className="py-1.5 text-xs" onClick={() => void wipe()}>
                  <IconAlert className="h-3.5 w-3.5" /> Confirm
                </Button>
                <Button variant="quiet" className="py-1.5 text-xs" onClick={() => setConfirmWipe(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                className="py-1.5 text-xs"
                disabled={backend.kind !== "local"}
                onClick={() => setConfirmWipe(true)}
              >
                <IconTrash className="h-3.5 w-3.5" /> Delete
              </Button>
            )}
          </Row>

          <Row label="Sign out" hint="Ends this session on this device.">
            <Button variant="ghost" className="py-1.5 text-xs" onClick={() => void signOut()}>
              <IconLogout className="h-3.5 w-3.5" /> Sign out
            </Button>
          </Row>
        </Panel>

        <Panel className="p-4">
          <SectionTitle hint="What this build is actually doing.">System</SectionTitle>

          <dl className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="panel-quiet p-2.5">
              <dt className="meta">Build</dt>
              <dd className="mt-0.5 font-mono text-mist-200">
                v{APP_VERSION} · {environmentLabel()}
              </dd>
            </div>
            <div className="panel-quiet p-2.5">
              <dt className="meta">Storage</dt>
              <dd className="mt-0.5 font-mono text-mist-200">
                {backend.kind === "firestore" ? "Cloud Firestore" : "Local demo store"}
              </dd>
            </div>
            <div className="panel-quiet p-2.5">
              <dt className="meta">Provider</dt>
              <dd className="mt-0.5 font-mono text-mist-200">{engine.providerId}</dd>
            </div>
            <div className="panel-quiet p-2.5">
              <dt className="meta">On-device</dt>
              <dd className="mt-0.5 text-mist-200">
                {availability.onDevice.label}
                <span className="mt-0.5 block text-[11px] text-mist-400">
                  {availability.onDevice.detail}
                </span>
              </dd>
            </div>
            <div className="panel-quiet p-2.5 sm:col-span-2">
              <dt className="meta">Cloud</dt>
              <dd className="mt-0.5 text-mist-200">
                {availability.cloud.label}
                <span className="mt-0.5 block text-[11px] text-mist-400">
                  {availability.cloud.detail}
                </span>
              </dd>
            </div>
          </dl>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={availability.onDevice.available ? "ok" : "warn"}>
              <IconCheck className="h-3 w-3" /> {describeSource("ON_DEVICE")}
            </Badge>
            <Badge tone={availability.cloud.available ? "cyan" : "neutral"}>{describeSource("CLOUD")}</Badge>
            <Badge tone={privacy.localOnlyMode ? "ok" : "neutral"}>
              {privacy.localOnlyMode ? "local-only enforced" : "hybrid routing"}
            </Badge>
            <span className={cx("font-mono text-[10px]", "text-mist-600")}>
              probed {availability.probedAt ? new Date(availability.probedAt).toLocaleTimeString() : "—"}
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}

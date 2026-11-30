import { useState } from "react";
import { useVeronica } from "@/state/VeronicaContext";
import { Button, Panel } from "@/components/ui";
import { AssistantView } from "./AssistantView";
import { IconResearch, IconSpark } from "@/components/icons";

const SUGGESTIONS = [
  "Compare on-device vs cloud inference trade-offs for a privacy product",
  "Research the current state of post-quantum TLS adoption",
  "Summarise what matters in the EU AI Act for small teams",
];

export function ResearchView() {
  const { send, runGoal, busy } = useVeronica();
  const [showIntro, setShowIntro] = useState(true);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {showIntro ? (
        <div className="border-b border-white/8 px-3 py-3 md:px-6">
          <Panel quiet className="mx-auto max-w-3xl p-3.5">
            <div className="flex items-start gap-3">
              <IconResearch className="mt-0.5 h-5 w-5 shrink-0 text-cyan-signal" />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Research workspace</h2>
                <p className="mt-0.5 text-xs text-mist-400">
                  Research routes to the cloud, checks your saved memory first, and can save its
                  findings as a memory when you approve.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      disabled={busy}
                      onClick={() => void send(s, { taskType: "research" })}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-left text-[11px] text-mist-300 hover:border-cyan-signal/40 hover:text-mist-100 disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                  <Button
                    variant="quiet"
                    className="py-1 text-[11px]"
                    disabled={busy}
                    onClick={() => {
                      void runGoal("Research the current state of post-quantum TLS and save the findings");
                    }}
                  >
                    <IconSpark className="h-3 w-3" /> Run as agent
                  </Button>
                </div>
              </div>
              <button
                className="btn-quiet px-1.5 py-1 text-mist-500"
                onClick={() => setShowIntro(false)}
                aria-label="Dismiss"
              >
                ✕
              </button>
            </div>
          </Panel>
        </div>
      ) : null}

      <AssistantView taskType="research" />
    </div>
  );
}

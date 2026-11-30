import { useEffect, useRef, useState } from "react";
import {
  describeSource,
  type ChatMessage,
  type TaskType,
} from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { clockTime } from "@/lib/format";
import { Badge, Button, EmptyState, Panel, Spinner, cx } from "@/components/ui";
import { RichText } from "@/components/RichText";
import { Composer } from "@/components/Composer";
import { useSpeechOutput } from "@/voice/useSpeech";
import {
  IconAlert,
  IconCheck,
  IconChip,
  IconCloud,
  IconSpark,
  IconSpeaker,
  IconSpeakerOff,
} from "@/components/icons";

const VOICE_KEY = "veronica.voiceOutput";

function MessageRow({ message }: { message: ChatMessage }) {
  const { devices } = useVeronica();
  const fromDevice = devices.find((d) => d.id === message.deviceId);
  const isUser = message.role === "user";

  return (
    <div className={cx("flex gap-3", isUser && "flex-row-reverse")}>
      <div
        className={cx(
          "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[11px]",
          isUser
            ? "border-white/15 bg-white/10 text-mist-200"
            : "border-violet-glow/40 bg-violet-glow/15 text-violet-glow",
        )}
        aria-hidden
      >
        {isUser ? "You" : <IconSpark className="h-3.5 w-3.5" />}
      </div>

      <div className={cx("min-w-0 max-w-[min(760px,88%)]", isUser && "text-right")}>
        <div
          className={cx(
            "rounded-2xl border px-3.5 py-2.5 text-left",
            isUser
              ? "border-white/10 bg-white/[0.06]"
              : "border-white/8 bg-ink-900/70",
          )}
        >
          {message.attachments && message.attachments.length > 0 ? (
            <div className="mb-2 flex gap-2">
              {message.attachments.map((a) => (
                <span key={a.id} className="chip">
                  {a.name}
                </span>
              ))}
            </div>
          ) : null}
          <RichText text={message.text} />
        </div>

        <div
          className={cx(
            "mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-mist-500",
            isUser && "justify-end",
          )}
        >
          <span>{clockTime(message.createdAt)}</span>
          {!isUser && message.source !== "NONE" ? (
            <span
              className={cx(
                "inline-flex items-center gap-1",
                message.source === "ON_DEVICE" ? "text-lime-signal" : "text-cyan-signal",
              )}
              title={message.reason}
            >
              {message.source === "ON_DEVICE" ? (
                <IconChip className="h-3 w-3" />
              ) : (
                <IconCloud className="h-3 w-3" />
              )}
              {describeSource(message.source)}
            </span>
          ) : null}
          {message.model ? <span className="text-mist-600">{message.model}</span> : null}
          {fromDevice ? <span className="text-mist-600">· {fromDevice.name}</span> : null}
        </div>
      </div>
    </div>
  );
}

function ApprovalCard() {
  const { pendingApproval, approveStep, skipStep, busy } = useVeronica();
  if (!pendingApproval) return null;
  const step =
    pendingApproval.task.steps.find((s) => s.status === "awaiting_approval") ??
    pendingApproval.task.steps.find((s) => s.status === "pending");

  return (
    <Panel className="animate-rise border-amber-warn/30 bg-amber-warn/[0.06] p-4">
      <div className="flex items-start gap-3">
        <IconAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-warn" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-amber-warn">Approval needed</h3>
          <p className="mt-0.5 text-sm text-mist-300">{pendingApproval.reason}</p>
          {step ? (
            <p className="mt-1.5 font-mono text-[11px] text-mist-400">
              {pendingApproval.task.title} → {step.title}
            </p>
          ) : null}
          <div className="mt-3 flex gap-2">
            <Button
              variant="primary"
              disabled={busy || !step}
              onClick={() => step && void approveStep(pendingApproval.task.id, step.id)}
            >
              <IconCheck className="h-4 w-4" /> Approve
            </Button>
            <Button
              variant="ghost"
              disabled={busy || !step}
              onClick={() => step && void skipStep(pendingApproval.task.id, step.id)}
            >
              Skip step
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/**
 * Speaks the newest assistant reply once, when voice output is on.
 * The setting is local to the browser; it is deliberately on by default so the
 * assistant is never a silent screen.
 */
function useSpokenReplies(messages: ChatMessage[]) {
  const { speak, cancel, speaking, supported } = useSpeechOutput();
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(VOICE_KEY) !== "off";
    } catch {
      return true;
    }
  });
  const spoken = useRef<string | null>(null);
  const last = [...messages].reverse().find((message) => message.role === "assistant");

  useEffect(() => {
    if (!enabled || !supported || !last) return;
    if (spoken.current === last.id) return;
    spoken.current = last.id;
    speak(last.text);
  }, [last, enabled, supported, speak]);

  useEffect(() => () => cancel(), [cancel]);

  const toggle = () => {
    setEnabled((current) => {
      const next = !current;
      try {
        localStorage.setItem(VOICE_KEY, next ? "on" : "off");
      } catch {
        /* private mode */
      }
      if (!next) cancel();
      return next;
    });
  };

  return { enabled, speaking, supported, toggle, stop: cancel };
}

export function AssistantView({ taskType }: { taskType?: TaskType }) {
  const {
    messages,
    busy,
    streamText,
    lastError,
    clearError,
    activeConversation,
    availability,
    firebaseMode,
  } = useVeronica();
  const voice = useSpokenReplies(messages);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          {!firebaseMode ? (
            <div className="rounded-xl border border-violet-glow/25 bg-violet-glow/[0.07] px-3.5 py-2.5 text-xs text-mist-300">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-violet-glow">
                demo mode
              </span>
              <span className="ml-2">
                No Firebase project configured. Storage is local to this browser and inference is
                simulated — {availability.onDevice.detail}
              </span>
            </div>
          ) : null}

          {messages.length === 0 && !busy ? (
            <EmptyState
              icon={<IconSpark className="h-8 w-8" />}
              title={activeConversation ? "This conversation is empty" : "Start with Veronica"}
              body={
                taskType === "research"
                  ? "Ask a research question. Veronica will check your memory first, then reason in the cloud, then offer to save the findings."
                  : "Ask a question, or switch on Agent mode to give Veronica a goal she plans and completes across tools."
              }
            />
          ) : null}

          {messages.map((m) => (
            <MessageRow key={m.id} message={m} />
          ))}

          {busy ? (
            <div className="flex gap-3">
              <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-violet-glow/40 bg-violet-glow/15 text-violet-glow">
                <IconSpark className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0 max-w-[min(760px,88%)] rounded-2xl border border-white/8 bg-ink-900/70 px-3.5 py-2.5">
                {streamText ? (
                  <RichText text={streamText} />
                ) : (
                  <span className="inline-flex items-center gap-2 text-sm text-mist-400">
                    <Spinner className="h-3.5 w-3.5" /> thinking
                  </span>
                )}
              </div>
            </div>
          ) : null}

          <ApprovalCard />

          {lastError ? (
            <Panel className="border-rose-danger/30 bg-rose-danger/[0.06] p-4">
              <div className="flex items-start gap-3">
                <IconAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-danger" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-rose-danger">
                    Could not complete that
                  </h3>
                  <p className="mt-0.5 text-sm text-mist-300">{lastError.message}</p>
                  {lastError.recovery ? (
                    <p className="mt-1 text-xs text-mist-400">{lastError.recovery}</p>
                  ) : null}
                  <div className="mt-2 flex gap-2">
                    {lastError.code ? <Badge tone="danger">{lastError.code}</Badge> : null}
                    <Button variant="quiet" className="py-1 text-xs" onClick={clearError}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            </Panel>
          ) : null}
        </div>
      </div>

      {voice.supported ? (
        <div className="mx-auto flex w-full max-w-3xl items-center justify-end gap-3 px-4 pb-1 text-[11px] text-mist-500">
          {voice.speaking ? (
            <button className="underline decoration-white/20 underline-offset-2" onClick={voice.stop}>
              Stop speaking
            </button>
          ) : null}
          <button
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition",
              voice.enabled
                ? "border-violet-glow/40 bg-violet-glow/10 text-violet-glow"
                : "border-white/10 text-mist-500 hover:text-mist-300",
            )}
            onClick={voice.toggle}
            aria-pressed={voice.enabled}
          >
            {voice.enabled ? (
              <IconSpeaker className="h-3.5 w-3.5" />
            ) : (
              <IconSpeakerOff className="h-3.5 w-3.5" />
            )}
            {voice.enabled ? "Voice on" : "Voice off"}
          </button>
        </div>
      ) : null}

      <Composer {...(taskType ? { taskType } : {})} />
    </div>
  );
}

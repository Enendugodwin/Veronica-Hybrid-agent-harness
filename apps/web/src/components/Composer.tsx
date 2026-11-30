import { useEffect, useRef, useState } from "react";
import { inferTaskType, type ImageInput, type TaskType } from "@veronica/contracts";
import { useVeronica } from "@/state/VeronicaContext";
import { useSpeechInput } from "@/voice/useSpeech";
import { Button, cx, Spinner } from "./ui";
import { IconClose, IconImage, IconMic, IconSend, IconSpark, IconStop } from "./icons";

async function fileToImage(file: File): Promise<ImageInput> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return {
    dataUrl,
    mimeType: file.type === "image/png" ? "image/png" : "image/jpeg",
  };
}

export function Composer({
  taskType,
  placeholder = "Ask Veronica anything, or describe a goal she should complete…",
  agentModeDefault = false,
}: {
  taskType?: TaskType;
  placeholder?: string;
  agentModeDefault?: boolean;
}) {
  const { send, runGoal, busy, stop, messages, engine, availability } = useVeronica();
  const [text, setText] = useState("");
  const [images, setImages] = useState<ImageInput[]>([]);
  const [agentMode, setAgentMode] = useState(agentModeDefault);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const textRef = useRef("");
  const micBase = useRef("");

  useEffect(() => {
    textRef.current = text;
  }, [text]);

  /** Send a finished utterance without waiting for the send button. */
  async function sendValue(value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (agentMode) {
      await runGoal(trimmed);
    } else {
      await send(trimmed, { ...(taskType ? { taskType } : {}) });
    }
    taRef.current?.focus();
  }

  const speakInput = useSpeechInput({
    onInterim: (t) => setText(micBase.current ? `${micBase.current} ${t}` : t),
    onFinal: (t) => {
      const value = t.trim();
      const base = micBase.current.trim();
      micBase.current = "";
      if (!value) {
        setText(base);
        return;
      }
      if (!base) {
        // Voice-first: a complete phrase is sent, so the mic alone can drive the app.
        setText("");
        void sendValue(value);
      } else {
        setText(`${base} ${value}`);
      }
    },
  });

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(200, ta.scrollHeight)}px`;
  }, [text]);

  const type = taskType ?? inferTaskType(text);
  // Mirrors the engine: multi-turn means Veronica has already answered here.
  const isMultiTurn = messages.some((m) => m.role === "assistant");
  const route = engine.previewRoute(type, isMultiTurn);

  async function handleSend() {
    const value = text.trim();
    if (!value && images.length === 0) return;
    const payload = images;
    setText("");
    setImages([]);
    if (agentMode && value) {
      await runGoal(value);
    } else {
      await send(value, {
        ...(taskType ? { taskType } : {}),
        ...(payload.length > 0 ? { images: payload } : {}),
      });
    }
    taRef.current?.focus();
  }

  return (
    <div className="border-t border-white/8 bg-ink-950/70 px-3 py-3 backdrop-blur-xl md:px-6">
      <div className="mx-auto max-w-3xl">
        {images.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-2">
            {images.map((img, i) => (
              <div key={i} className="relative">
                <img
                  src={img.dataUrl}
                  alt={`Attachment ${i + 1}`}
                  className="h-16 w-16 rounded-lg border border-white/10 object-cover"
                />
                <button
                  className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border border-white/20 bg-ink-900 text-mist-300 hover:text-white"
                  onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                  aria-label={`Remove attachment ${i + 1}`}
                >
                  <IconClose className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div
          className={cx(
            "rounded-2xl border bg-ink-900/80 p-2 transition-colors",
            agentMode ? "border-violet-glow/40" : "border-white/10",
          )}
        >
          <div className="flex items-end gap-1.5">
            <textarea
              ref={taRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!busy) void handleSend();
                }
              }}
              rows={1}
              placeholder={agentMode ? "Describe a goal — Veronica will plan and execute it…" : placeholder}
              className="max-h-[200px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-mist-100 placeholder:text-mist-500 focus:outline-none"
              aria-label="Message"
            />

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg"
              multiple
              className="hidden"
              onChange={async (e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 3);
                const converted = await Promise.all(files.map(fileToImage));
                setImages((prev) => [...prev, ...converted].slice(0, 3));
                e.target.value = "";
              }}
            />

            <button
              className={cx(
                "btn-quiet mb-1 px-2 py-1.5",
                speakInput.listening && "text-rose-danger",
              )}
              onClick={() => {
                if (speakInput.listening) {
                  speakInput.stop();
                } else {
                  micBase.current = textRef.current;
                  speakInput.start();
                }
              }}
              disabled={!speakInput.supported}
              title={speakInput.supported ? "Voice input" : "Voice input unsupported"}
              aria-label="Voice input"
            >
              <IconMic className={cx("h-4 w-4", speakInput.listening && "animate-pulse-dot")} />
            </button>

            <button
              className="btn-quiet mb-1 px-2 py-1.5"
              onClick={() => fileRef.current?.click()}
              title="Attach an image"
              aria-label="Attach an image"
            >
              <IconImage className="h-4 w-4" />
            </button>

            {busy ? (
              <Button variant="danger" className="mb-1 px-3 py-1.5" onClick={stop}>
                <IconStop className="h-4 w-4" /> Stop
              </Button>
            ) : (
              <Button
                variant="primary"
                className="mb-1 px-3 py-1.5"
                onClick={() => void handleSend()}
                disabled={!text.trim() && images.length === 0}
              >
                {agentMode ? <IconSpark className="h-4 w-4" /> : <IconSend className="h-4 w-4" />}
                {agentMode ? "Run" : "Send"}
              </Button>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1">
          <button
            onClick={() => setAgentMode((v) => !v)}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] transition-colors",
              agentMode
                ? "border-violet-glow/40 bg-violet-glow/10 text-violet-glow"
                : "border-white/10 text-mist-400 hover:text-mist-200",
            )}
            aria-pressed={agentMode}
          >
            <IconSpark className="h-3 w-3" />
            {agentMode ? "Agent mode on" : "Agent mode"}
          </button>

          <span className="font-mono text-[11px] text-mist-500">
            {type} · {route.ok ? (route.source === "ON_DEVICE" ? "on-device" : "cloud") : "needs cloud"}
            {!route.ok ? ` · ${route.reason}` : ""}
          </span>

          {availability.onDevice.kind === "simulated" ? (
            <span className="font-mono text-[11px] text-amber-warn">demo engine</span>
          ) : null}

          {busy ? (
            <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-mist-400">
              <Spinner className="h-3 w-3" /> working
            </span>
          ) : null}
        </div>

        {speakInput.error ? (
          <p className="mt-1 px-1 text-[11px] text-rose-danger">{speakInput.error}</p>
        ) : null}
      </div>
    </div>
  );
}

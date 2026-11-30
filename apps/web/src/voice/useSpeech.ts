import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Voice input/output.
 *
 * Web Speech API only — feature-detected, never assumed. Android uses the native
 * SpeechRecognizer instead (see VoiceController.kt).
 */

interface SpeechResultAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechResultAlternative;
  length: number;
}
interface SpeechEvent {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function useSpeechInput(options: {
  onFinal: (text: string) => void;
  onInterim?: (text: string) => void;
}): {
  supported: boolean;
  listening: boolean;
  error: string | null;
  start: () => void;
  stop: () => void;
} {
  const ctor = recognitionCtor();
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<RecognitionLike | null>(null);
  const cb = useRef(options);
  cb.current = options;

  const stop = useCallback(() => {
    ref.current?.stop();
    ref.current = null;
    setListening(false);
  }, []);

  const start = useCallback(() => {
    if (!ctor) {
      setError("Speech recognition is not available in this browser.");
      return;
    }
    if (ref.current) return;
    const rec = new ctor();
    rec.lang = navigator.language || "en-US";
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (!result) continue;
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) cb.current.onFinal(text.trim());
        else interim += text;
      }
      if (interim) cb.current.onInterim?.(interim);
    };
    rec.onerror = (e) => {
      setError(
        e.error === "not-allowed"
          ? "Microphone permission was denied."
          : `Speech error: ${e.error}`,
      );
      setListening(false);
      ref.current = null;
    };
    rec.onend = () => {
      setListening(false);
      ref.current = null;
    };

    try {
      rec.start();
      ref.current = rec;
      setError(null);
      setListening(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [ctor]);

  useEffect(() => () => ref.current?.abort(), []);

  return { supported: !!ctor, listening, error, start, stop };
}

export function useSpeechOutput(): {
  supported: boolean;
  speaking: boolean;
  speak: (text: string) => void;
  cancel: () => void;
} {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [speaking, setSpeaking] = useState(false);

  const cancel = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      if (!supported || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.slice(0, 4000));
      utterance.rate = 1.02;
      utterance.pitch = 1;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [supported],
  );

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return { supported, speaking, speak, cancel };
}

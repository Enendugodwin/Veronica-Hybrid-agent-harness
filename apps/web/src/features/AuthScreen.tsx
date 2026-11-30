import { useState } from "react";
import { useVeronica } from "@/state/VeronicaContext";
import { friendlyAuthError, startDemoSession } from "@/state/auth";
import { Button, CheckLine, Spinner } from "@/components/ui";
import { IconAlert, IconChip, IconCloud, IconDevices, IconSpark } from "@/components/icons";

export function AuthScreen() {
  const { signIn, signUp, signInWithGoogle, firebaseMode } = useVeronica();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signin") await signIn(email.trim(), password);
      else await signUp(email.trim(), password, name);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/8 p-10 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff22 1px, transparent 1px), linear-gradient(to bottom, #ffffff22 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(600px 400px at 30% 20%, black, transparent)",
          }}
        />

        <div className="relative flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-deep to-cyan-signal/70 text-white shadow-lg shadow-violet-deep/30">
            <IconSpark className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-[0.2em]">VERONICA</div>
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-mist-500">
              personal AI operating layer
            </div>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            One assistant.
            <br />
            <span className="gradient-text">Two devices. No lost context.</span>
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-mist-400">
            Veronica keeps a shared memory and a shared task list between Android and the web, and
            runs inference where it belongs — on your device when it can, in the cloud when it must.
          </p>

          <ul className="mt-6 space-y-2">
            <CheckLine>
              Hybrid inference on Firebase AI Logic: Gemini Nano on-device, cloud Gemini as fallback
            </CheckLine>
            <CheckLine>Cross-device task handoff, not just chat sync</CheckLine>
            <CheckLine>An agent loop with explicit permission gates</CheckLine>
            <CheckLine>Local-only mode that refuses to send anything away</CheckLine>
          </ul>
        </div>

        <div className="relative flex flex-wrap gap-2">
          <span className="chip">
            <IconChip className="h-3 w-3" /> on-device
          </span>
          <span className="chip">
            <IconCloud className="h-3 w-3" /> cloud fallback
          </span>
          <span className="chip">
            <IconDevices className="h-3 w-3" /> shared state
          </span>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-violet-deep to-cyan-signal/70">
              <IconSpark className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold tracking-[0.18em]">VERONICA</span>
          </div>

          <h2 className="text-xl font-semibold tracking-tight">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h2>
          <p className="mt-1 text-sm text-mist-400">
            {firebaseMode
              ? "Sign in to pick up your memory and tasks on this device."
              : "No Firebase project configured — this creates a local demo identity."}
          </p>

          <form onSubmit={(e) => void submit(e)} className="mt-5 space-y-3">
            {mode === "signup" ? (
              <div>
                <label className="mb-1 block text-xs text-mist-400" htmlFor="name">
                  Name
                </label>
                <input
                  id="name"
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="Alex"
                />
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs text-mist-400" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="field"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-mist-400" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="field"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                placeholder={firebaseMode ? "••••••••" : "any 4+ characters"}
              />
            </div>

            {error ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-rose-danger/30 bg-rose-danger/10 px-2.5 py-2 text-xs text-rose-danger">
                <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            ) : null}

            <Button variant="primary" type="submit" className="w-full" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : null}
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          {firebaseMode ? (
            <>
              <div className="my-4 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/10" />
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">
                  or
                </span>
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <Button
                variant="ghost"
                className="w-full"
                onClick={() => {
                  void signInWithGoogle().catch((err: unknown) =>
                    setError(friendlyAuthError(err)),
                  );
                }}
              >
                Continue with Google
              </Button>
            </>
          ) : null}

          <p className="mt-4 text-center text-xs text-mist-400">
            {mode === "signin" ? "No account yet?" : "Already have one?"}{" "}
            <button
              className="text-violet-glow hover:underline"
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError(null);
              }}
            >
              {mode === "signin" ? "Sign up" : "Sign in"}
            </button>
          </p>

          <Button
            variant="ghost"
            className="mt-4 w-full"
            onClick={() => {
              startDemoSession();
              window.location.reload();
            }}
          >
            Continue in demo mode
          </Button>

          {!firebaseMode ? (
            <p className="mt-5 rounded-lg border border-amber-warn/25 bg-amber-warn/[0.06] px-3 py-2 text-[11px] leading-relaxed text-mist-300">
              <span className="font-mono uppercase tracking-[0.14em] text-amber-warn">demo</span> —
              data stays in this browser and inference is simulated. Add Firebase keys to{" "}
              <code className="font-mono text-cyan-signal">.env.local</code> for the real hybrid
              engine.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { initFirebase, getFirebase } from "@/firebase/client";
import { isFirebaseConfigured, setDemoOverride } from "@/firebase/config";

export interface Session {
  uid: string;
  email?: string;
  displayName: string;
  photoUrl?: string;
  /** True when the account is a local-only demo identity. */
  demo: boolean;
}

const DEMO_KEY = "veronica.demo.session";

function readDemoSession(): Session | null {  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed.uid ? { ...parsed, demo: true } : null;
  } catch {
    return null;
  }
}

export function toSession(user: User): Session {
  return {
    uid: user.uid,
    email: user.email ?? undefined,
    displayName: user.displayName ?? user.email?.split("@")[0] ?? "You",
    photoUrl: user.photoURL ?? undefined,
    demo: false,
  };
}

/**
 * Firebase auth errors are codes, not sentences. Translate the ones a real setup
 * actually produces, so a missing console toggle reads as an instruction rather
 * than "Firebase: Error (auth/configuration-not-found)."
 */
export function friendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = /\((auth\/[a-z-]+)\)/.exec(raw)?.[1] ?? "";
  switch (code) {
    case "auth/configuration-not-found":
      return "Authentication is not initialised on this Firebase project yet. Console → Authentication → Get started → Email/Password → Enable.";
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is disabled. Console → Authentication → Sign-in method → Email/Password → Enable.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email or password is incorrect.";
    case "auth/email-already-in-use":
      return "That email already has an account — switch to Sign in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/invalid-email":
      return "That does not look like a valid email address.";
    case "auth/network-request-failed":
      return "Network error reaching Firebase. Check your connection.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a minute and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorised for sign-in. Add it under Authentication → Settings → Authorized domains.";
    case "auth/api-key-not-valid":
      return "The Firebase API key does not match this project. Re-check .env.local.";
    default:
      return raw;
  }
}

export function useAuth(): {
  session: Session | null;
  loading: boolean;
  error: string | null;
  firebaseMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  clearError: () => void;
} {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsub = () => {};
    (async () => {
      if (!isFirebaseConfigured) {
        setSession(readDemoSession());
        setLoading(false);
        return;
      }
      const bundle = await initFirebase();
      if (!bundle) {
        setSession(readDemoSession());
        setLoading(false);
        return;
      }
      unsub = onAuthStateChanged(bundle.auth, (user) => {
        setSession(user ? toSession(user) : null);
        setLoading(false);
      });
    })().catch((err: unknown) => {
      console.error("[veronica] auth init failed", err);
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    if (!isFirebaseConfigured) {
      if (!email.includes("@")) throw new Error("Enter an email address.");
      if (password.length < 4) throw new Error("Demo password needs 4+ characters.");
      const demo: Session = {
        uid: `demo_${email.toLowerCase().replace(/[^a-z0-9]/g, "_")}`,
        email,
        displayName: email.split("@")[0] ?? "You",
        demo: true,
      };
      localStorage.setItem(DEMO_KEY, JSON.stringify(demo));
      setSession(demo);
      return;
    }
    const bundle = await initFirebase();
    if (!bundle) throw new Error("Firebase failed to initialise.");
    await signInWithEmailAndPassword(bundle.auth, email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    setError(null);
    if (!isFirebaseConfigured) {
      await signIn(email, password);
      return;
    }
    const bundle = await initFirebase();
    if (!bundle) throw new Error("Firebase failed to initialise.");
    const cred = await createUserWithEmailAndPassword(bundle.auth, email, password);
    if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
  }, [signIn]);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    if (!isFirebaseConfigured) {
      throw new Error("Google sign-in needs a configured Firebase project.");
    }
    const bundle = await initFirebase();
    if (!bundle) throw new Error("Firebase failed to initialise.");
    await signInWithPopup(bundle.auth, new GoogleAuthProvider());
  }, []);

  const signOut = useCallback(async () => {
    if (!isFirebaseConfigured) {
      localStorage.removeItem(DEMO_KEY);
      setDemoOverride(false);
      setSession(null);
      return;
    }
    const bundle = getFirebase();
    if (bundle) await fbSignOut(bundle.auth);
    setSession(null);
  }, []);

  return {
    session,
    loading,
    error,
    firebaseMode: isFirebaseConfigured,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
    clearError: () => setError(null),
  };
}

/**
 * Enter the app with a local demo identity, without a Firebase project.
 * Used by the "Continue in demo mode" action so a judge can always get in.
 */
export function startDemoSession(displayName = "Demo"): Session {
  const session: Session = {
    uid: `demo-${Math.random().toString(36).slice(2, 10)}`,
    email: "demo@veronica.local",
    displayName,
    demo: true,
  };
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(session));
    // Opt this browser out of Firebase until it signs out again, so the demo
    // entry works even when .env.local holds real project keys.
    setDemoOverride(true);
  } catch {
    /* private mode: the in-memory session still works after reload */
  }
  return session;
}

/**
 * Firebase configuration, read from Vite env.
 *
 * If the required keys are missing the app runs in DEMO MODE: local storage plus a
 * clearly-labelled simulated inference engine. That is a deliberate design choice —
 * a judge (or a new contributor) can clone this repo and see the whole product
 * working without provisioning a Blaze project first.
 */

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const env = import.meta.env as Record<string, string | undefined>;

function readConfig(): FirebaseConfig | null {
  const cfg: FirebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY ?? "",
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? "",
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? "",
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: env.VITE_FIREBASE_APP_ID ?? "",
  };
  const complete =
    cfg.apiKey.length > 0 &&
    cfg.authDomain.length > 0 &&
    cfg.projectId.length > 0 &&
    cfg.appId.length > 0;
  return complete ? cfg : null;
}

export const firebaseConfig: FirebaseConfig | null = readConfig();

/**
 * `VITE_FORCE_DEMO=1` pins the app to demo mode even when real credentials exist.
 * Used by the Playwright suite and useful for demos on a machine whose project
 * should not be touched. Process env wins over `.env.local` in Vite.
 */
export const forceDemo = env.VITE_FORCE_DEMO === "1";

const DEMO_OVERRIDE_KEY = "veronica.forceDemo";

/**
 * A per-browser opt-out, written by "Continue in demo mode". It matters when the
 * build has real keys but the project has no sign-in provider enabled yet: the
 * app must be able to run the local graph instead of failing on Firestore init.
 */
function demoOverride(): boolean {
  try {
    return localStorage.getItem(DEMO_OVERRIDE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoOverride(on: boolean): void {
  try {
    if (on) localStorage.setItem(DEMO_OVERRIDE_KEY, "1");
    else localStorage.removeItem(DEMO_OVERRIDE_KEY);
  } catch {
    /* private mode: the reload will fall back to the normal path */
  }
}

export const isFirebaseConfigured = firebaseConfig !== null && !forceDemo && !demoOverride();

export const useEmulators = env.VITE_USE_EMULATORS === "1";
export const emulatorHost = env.VITE_EMULATOR_HOST ?? "127.0.0.1";

export const appCheckSiteKey = env.VITE_APPCHECK_RECAPTCHA_SITE_KEY ?? "";
export const appCheckDebug = env.VITE_APPCHECK_DEBUG === "1";

export const cloudModel = env.VITE_CLOUD_MODEL ?? "gemini-2.5-flash";

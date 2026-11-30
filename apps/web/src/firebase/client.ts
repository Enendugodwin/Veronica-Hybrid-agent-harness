import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, connectAuthEmulator, type Auth } from "firebase/auth";
import {
  initializeFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from "firebase/firestore";
import { getStorage, connectStorageEmulator, type FirebaseStorage } from "firebase/storage";
import {
  appCheckSiteKey,
  appCheckDebug,
  emulatorHost,
  firebaseConfig,
  isFirebaseConfigured,
  useEmulators,
} from "./config";

/**
 * Lazily-initialised Firebase singletons.
 *
 * Everything is behind `getFirebase()` so that demo mode (no config) never even
 * imports the Firebase runtime into the critical path.
 */

export interface FirebaseBundle {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
}

let bundle: FirebaseBundle | null = null;
let initPromise: Promise<FirebaseBundle | null> | null = null;

export function getFirebase(): FirebaseBundle | null {
  return bundle;
}

export async function initFirebase(): Promise<FirebaseBundle | null> {
  if (!isFirebaseConfigured || !firebaseConfig) return null;
  if (bundle) return bundle;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);

    // Offline-capable cache with multi-tab support: the cross-device queue depends on it.
    const db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    const storage = getStorage(app);

    if (useEmulators) {
      connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(db, emulatorHost, 8080);
      connectStorageEmulator(storage, emulatorHost, 9199);
    }

    await installAppCheck(app);

    bundle = { app, auth, db, storage };
    return bundle;
  })();

  return initPromise;
}

/**
 * App Check. Enabled only when a site key is present, so local development and demo
 * mode work without it. The debug provider is used when explicitly requested.
 */
async function installAppCheck(app: FirebaseApp): Promise<void> {
  if (!appCheckSiteKey && !appCheckDebug) return;
  try {
    const { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } =
      await import("firebase/app-check");

    if (appCheckDebug) {
      (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey || "debug"), isTokenAutoRefreshEnabled: true });
      return;
    }

    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn("[veronica] App Check failed to initialise:", err);
  }
}

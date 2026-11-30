import { isFirebaseConfigured } from "@/firebase/config";
import { FirestoreBackend } from "./firestoreBackend";
import { LocalBackend } from "./localBackend";
import type { DataBackend } from "./types";

export { LocalBackend } from "./localBackend";
export { FirestoreBackend } from "./firestoreBackend";
export * from "./types";

let instance: DataBackend | null = null;

/**
 * One backend per page load. Firestore when configured, local demo store otherwise.
 * The choice is surfaced in the UI so the user always knows where their data is.
 */
export function getBackend(): DataBackend {
  if (!instance) {
    instance = isFirebaseConfigured ? new FirestoreBackend() : new LocalBackend();
  }
  return instance;
}

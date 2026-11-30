import { isFirebaseConfigured } from "@/firebase/config";
import { DemoProvider } from "./demoProvider";
import { FirebaseProvider } from "./firebaseProvider";
import type { InferenceProvider } from "./provider";

export * from "./provider";
export * from "./availability";
export * from "./hybrid";
export { DemoProvider } from "./demoProvider";
export { FirebaseProvider } from "./firebaseProvider";

let provider: InferenceProvider | null = null;

export function getProvider(): InferenceProvider {
  if (!provider) {
    provider = isFirebaseConfigured ? new FirebaseProvider() : new DemoProvider();
  }
  return provider;
}

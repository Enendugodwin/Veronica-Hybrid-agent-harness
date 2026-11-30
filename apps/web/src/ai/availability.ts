import { chromeLanguageModel, isOnline } from "@/lib/platform";
import { isFirebaseConfigured } from "@/firebase/config";

/**
 * Runtime availability probing.
 *
 * On-device Gemini Nano is NOT present on most machines. This module answers
 * "can this browser actually do it right now?" and the answer is rendered in the UI.
 */

export type OnDeviceKind = "chrome-nano" | "simulated" | "none";

export interface OnDeviceStatus {
  available: boolean;
  kind: OnDeviceKind;
  label: string;
  detail: string;
  /** True when the model is supported but needs a one-time download. */
  downloadRequired: boolean;
}

export interface CloudStatus {
  available: boolean;
  label: string;
  detail: string;
}

export interface InferenceAvailability {
  onDevice: OnDeviceStatus;
  cloud: CloudStatus;
  probedAt: number;
}

function mapChromeAvailability(value: string): {
  available: boolean;
  downloadRequired: boolean;
  detail: string;
} {
  switch (value) {
    case "available":
    case "readily":
      return { available: true, downloadRequired: false, detail: "Gemini Nano is ready on this browser." };
    case "downloadable":
    case "after-download":
      return {
        available: false,
        downloadRequired: true,
        detail: "Gemini Nano is supported but needs a one-time download (~2 GB).",
      };
    case "downloading":
      return { available: false, downloadRequired: true, detail: "Gemini Nano is downloading." };
    case "unavailable":
    case "no":
      return { available: false, downloadRequired: false, detail: "Hardware or OS does not support Gemini Nano." };
    default:
      return { available: false, downloadRequired: false, detail: `Unknown state: ${value}` };
  }
}

export async function probeAvailability(): Promise<InferenceAvailability> {
  const online = isOnline();

  // Demo mode: no Firebase project configured. Be explicit that this is simulated.
  if (!isFirebaseConfigured) {
    return {
      onDevice: {
        available: true,
        kind: "simulated",
        label: "Simulated local engine",
        detail:
          "No Firebase project configured. On-device inference is simulated locally so you can exercise the routing and UI.",
        downloadRequired: false,
      },
      cloud: {
        available: false,
        label: "Cloud unavailable",
        detail: "Add Firebase credentials in .env.local to enable Firebase AI Logic.",
      },
      probedAt: Date.now(),
    };
  }

  const lm = chromeLanguageModel();
  if (!lm) {
    return {
      onDevice: {
        available: false,
        kind: "none",
        label: "No on-device model",
        detail:
          "Chrome's Prompt API was not found. Hybrid on-device inference needs desktop Chrome 139+.",
        downloadRequired: false,
      },
      cloud: {
        available: online,
        label: online ? "Cloud ready" : "Offline",
        detail: online
          ? "Firebase AI Logic will serve every request."
          : "Reconnect to use cloud inference.",
      },
      probedAt: Date.now(),
    };
  }

  let state = { available: false, downloadRequired: false, detail: "Probe returned no state." };
  try {
    if (typeof lm.availability === "function") {
      state = mapChromeAvailability(await lm.availability());
    } else if (typeof lm.capabilities === "function") {
      const caps = await lm.capabilities();
      state = mapChromeAvailability(caps.available);
    }
  } catch (err) {
    state = {
      available: false,
      downloadRequired: false,
      detail: `Availability probe failed: ${String(err)}`,
    };
  }

  return {
    onDevice: {
      available: state.available,
      kind: "chrome-nano",
      label: state.available ? "Gemini Nano" : "Gemini Nano unavailable",
      detail: state.detail,
      downloadRequired: state.downloadRequired,
    },
    cloud: {
      available: online,
      label: online ? "Cloud ready" : "Offline",
      detail: online
        ? "Cloud Gemini is available as a fallback."
        : "Offline — cloud fallback is not possible right now.",
    },
    probedAt: Date.now(),
  };
}

export const UNPROBED: InferenceAvailability = {
  onDevice: {
    available: false,
    kind: "none",
    label: "Checking…",
    detail: "Probing this device for on-device model support.",
    downloadRequired: false,
  },
  cloud: { available: false, label: "Checking…", detail: "Probing cloud availability." },
  probedAt: 0,
};

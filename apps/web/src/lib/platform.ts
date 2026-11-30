import type { DeviceCapabilities, Platform } from "@veronica/contracts";

/** Runtime environment facts. Everything here is probed, never assumed. */

export const APP_VERSION = "0.1.0";

export function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function platform(): Platform {
  return "web";
}

export function browserLabel(): string {
  if (!isBrowser()) return "unknown";
  const ua = navigator.userAgent;
  const chrome = ua.match(/Chrome\/(\d+)/);
  const edge = ua.match(/Edg\/(\d+)/);
  const firefox = ua.match(/Firefox\/(\d+)/);
  if (edge?.[1]) return `Edge ${edge[1]}`;
  if (chrome?.[1]) return `Chrome ${chrome[1]}`;
  if (firefox?.[1]) return `Firefox ${firefox[1]}`;
  return navigator.userAgent.slice(0, 40);
}

export function osLabel(): string {
  if (!isBrowser()) return "unknown";
  const ua = navigator.userAgent;
  if (/Windows NT 10/.test(ua)) return "Windows";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad/.test(ua)) return "iOS";
  if (/Linux/.test(ua)) return "Linux";
  return "unknown OS";
}

export function environmentLabel(): string {
  return `${browserLabel()} / ${osLabel()}`;
}

/** Chrome's Prompt API (Gemini Nano) lives at one of these globals depending on version. */
export interface ChromeLanguageModel {
  availability?: (opts?: unknown) => Promise<string>;
  capabilities?: () => Promise<{ available: string }>;
  create?: (opts?: unknown) => Promise<unknown>;
}

export function chromeLanguageModel(): ChromeLanguageModel | undefined {
  if (!isBrowser()) return undefined;
  const w = window as unknown as {
    LanguageModel?: ChromeLanguageModel;
    ai?: { languageModel?: ChromeLanguageModel };
  };
  return w.LanguageModel ?? w.ai?.languageModel;
}

export function hasCamera(): boolean {
  return isBrowser() && !!navigator.mediaDevices?.getUserMedia;
}

export function hasMicrophone(): boolean {
  return isBrowser() && !!navigator.mediaDevices?.getUserMedia;
}

export function hasNotifications(): boolean {
  return isBrowser() && "Notification" in window;
}

export function probeCapabilities(onDeviceAI: boolean): DeviceCapabilities {
  return {
    onDeviceAI,
    camera: hasCamera(),
    microphone: hasMicrophone(),
    notifications: hasNotifications(),
    offlineQueue: typeof localStorage !== "undefined",
  };
}

export function isOnline(): boolean {
  return !isBrowser() || navigator.onLine;
}

export function deviceName(): string {
  return `${browserLabel()} on ${osLabel()}`;
}

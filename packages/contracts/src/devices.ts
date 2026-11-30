import { z } from "zod";

/**
 * Device registry. Every signed-in client registers itself so Veronica can show
 * "where am I running", route handoffs, and pick the best executor for a task
 * (e.g. prefer an Android device for camera work).
 */

export const PLATFORMS = ["web", "android"] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface DeviceCapabilities {
  /** Runtime-probed, never assumed. */
  onDeviceAI: boolean;
  camera: boolean;
  microphone: boolean;
  notifications: boolean;
  offlineQueue: boolean;
}

export interface DeviceRecord {
  id: string;
  uid: string;
  name: string;
  platform: Platform;
  appVersion: string;
  /** e.g. "Chrome 139 / Windows" or "Pixel 9 / Android 16" */
  environment: string;
  capabilities: DeviceCapabilities;
  lastActiveAt: number;
  registeredAt: number;
  /** FCM token on Android; unused on Web. */
  pushToken?: string;
}

export const deviceSchema = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  name: z.string().min(1).max(120),
  platform: z.enum(PLATFORMS),
  appVersion: z.string().max(64),
  environment: z.string().max(200),
  capabilities: z.object({
    onDeviceAI: z.boolean(),
    camera: z.boolean(),
    microphone: z.boolean(),
    notifications: z.boolean(),
    offlineQueue: z.boolean(),
  }),
  lastActiveAt: z.number().int().nonnegative(),
  registeredAt: z.number().int().nonnegative(),
  pushToken: z.string().max(4096).optional(),
});

export const EMPTY_CAPABILITIES: DeviceCapabilities = {
  onDeviceAI: false,
  camera: false,
  microphone: false,
  notifications: false,
  offlineQueue: false,
};

/** A device counts as "live" if it checked in during the last 2 minutes. */
export const DEVICE_LIVE_WINDOW_MS = 2 * 60 * 1000;

export function isLive(device: DeviceRecord, now = Date.now()): boolean {
  return now - device.lastActiveAt < DEVICE_LIVE_WINDOW_MS;
}

export function bestDeviceFor(
  devices: DeviceRecord[],
  need: keyof DeviceCapabilities,
): DeviceRecord | undefined {
  return devices
    .filter((d) => d.capabilities[need])
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];
}

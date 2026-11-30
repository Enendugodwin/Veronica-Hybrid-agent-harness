import { z } from "zod";
import type { InferenceMode } from "./inference";

/** User profile + AI preferences + privacy settings. All user-owned, all editable. */

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AiPreferences {
  defaultMode: InferenceMode;
  /** Cloud model id used when routing to cloud. */
  cloudModel: string;
  cloudFallbackAllowed: boolean;
  showInferenceSource: boolean;
  streamingEnabled: boolean;
}

export interface PrivacySettings {
  /** Force `ONLY_ON_DEVICE` for everything except requests that physically require cloud. */
  localOnlyMode: boolean;
  /** Require approval before Veronica writes a memory on its own. */
  requireMemoryApproval: boolean;
  /** Ask before any agent step that leaves the device. */
  requireNetworkApproval: boolean;
  /** Days to keep conversation history; 0 = keep until deleted. */
  retentionDays: number;
}

export const DEFAULT_AI_PREFERENCES: AiPreferences = {
  defaultMode: "PREFER_ON_DEVICE",
  cloudModel: "gemini-2.5-flash",
  cloudFallbackAllowed: true,
  showInferenceSource: true,
  streamingEnabled: true,
};

export const DEFAULT_PRIVACY: PrivacySettings = {
  localOnlyMode: false,
  requireMemoryApproval: true,
  requireNetworkApproval: false,
  retentionDays: 0,
};

export const aiPreferencesSchema = z.object({
  defaultMode: z.enum([
    "PREFER_ON_DEVICE",
    "ONLY_ON_DEVICE",
    "PREFER_IN_CLOUD",
    "ONLY_IN_CLOUD",
  ]),
  cloudModel: z.string().min(1).max(128),
  cloudFallbackAllowed: z.boolean(),
  showInferenceSource: z.boolean(),
  streamingEnabled: z.boolean(),
});

export const privacySettingsSchema = z.object({
  localOnlyMode: z.boolean(),
  requireMemoryApproval: z.boolean(),
  requireNetworkApproval: z.boolean(),
  retentionDays: z.number().int().min(0).max(3650),
});

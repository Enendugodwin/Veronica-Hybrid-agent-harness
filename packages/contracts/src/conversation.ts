import { z } from "zod";

/**
 * Conversation contracts. A conversation is shared by every device the user signs
 * in on; messages carry the id of the device that produced them so the UI can show
 * "sent from Pixel" vs "sent from Web".
 */
export const MESSAGE_ROLES = ["user", "assistant", "system", "tool"] as const;
export type MessageRole = (typeof MESSAGE_ROLES)[number];

export type InferenceSourceLabel = "ON_DEVICE" | "CLOUD" | "NONE";

export interface Attachment {
  id: string;
  kind: "image" | "pdf" | "text";
  name: string;
  mimeType: string;
  /** Storage path for cloud-synced attachments; data URL kept only for on-device use. */
  storagePath?: string;
  sizeBytes?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  uid: string;
  role: MessageRole;
  text: string;
  /** Which inference engine produced this message. `NONE` for user/system rows. */
  source: InferenceSourceLabel;
  model?: string;
  /** Routing explanation captured at generation time. */
  reason?: string;
  attachments?: Attachment[];
  deviceId: string;
  createdAt: number;
}

export interface Conversation {
  id: string;
  uid: string;
  title: string;
  /** Short rolling summary used as context on new devices. */
  summary?: string;
  lastMessagePreview?: string;
  messageCount: number;
  pinned: boolean;
  originDeviceId: string;
  createdAt: number;
  updatedAt: number;
  /** Optimistic-concurrency token; bumped on every server write. */
  version: number;
}

export const chatMessageSchema = z.object({
  id: z.string().min(1).max(128),
  conversationId: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  role: z.enum(MESSAGE_ROLES),
  text: z.string().max(40_000),
  source: z.enum(["ON_DEVICE", "CLOUD", "NONE"]),
  model: z.string().max(128).optional(),
  reason: z.string().max(500).optional(),
  attachments: z
    .array(
      z.object({
        id: z.string().max(128),
        kind: z.enum(["image", "pdf", "text"]),
        name: z.string().max(256),
        mimeType: z.string().max(128),
        storagePath: z.string().max(512).optional(),
        sizeBytes: z.number().int().nonnegative().optional(),
      }),
    )
    .max(8)
    .optional(),
  deviceId: z.string().min(1).max(128),
  createdAt: z.number().int().nonnegative(),
});

export const conversationSchema = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  title: z.string().min(1).max(200),
  summary: z.string().max(4000).optional(),
  lastMessagePreview: z.string().max(500).optional(),
  messageCount: z.number().int().nonnegative(),
  pinned: z.boolean(),
  originDeviceId: z.string().min(1).max(128),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  version: z.number().int().nonnegative(),
});

export function titleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New conversation";
  return clean.length <= 60 ? clean : `${clean.slice(0, 57)}…`;
}

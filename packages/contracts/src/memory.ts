import { z } from "zod";

/**
 * Memory engine contracts.
 *
 * Four categories ONLY (per the brief). Memory is opt-in and user-controlled:
 * conversations are never silently promoted to long-term memory.
 */
export const MEMORY_CATEGORIES = [
  "conversation",
  "preference",
  "project",
  "knowledge",
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export const memoryCategorySchema = z.enum(MEMORY_CATEGORIES);

/** `private` memories are forced through on-device inference wherever possible. */
export type MemorySensitivity = "normal" | "private";

export interface MemorySourceRef {
  conversationId?: string;
  messageId?: string;
  documentName?: string;
  url?: string;
}

export interface MemoryRecord {
  id: string;
  uid: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  sensitivity: MemorySensitivity;
  pinned: boolean;
  source?: MemorySourceRef;
  createdAt: number;
  updatedAt: number;
}

export const memoryRecordSchema = z.object({
  id: z.string().min(1).max(128),
  uid: z.string().min(1).max(128),
  category: memoryCategorySchema,
  title: z.string().min(1).max(200),
  content: z.string().min(1).max(20_000),
  tags: z.array(z.string().max(64)).max(24),
  sensitivity: z.enum(["normal", "private"]),
  pinned: z.boolean(),
  source: z
    .object({
      conversationId: z.string().max(128).optional(),
      messageId: z.string().max(128).optional(),
      documentName: z.string().max(256).optional(),
      url: z.string().max(2048).optional(),
    })
    .optional(),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  conversation: "Conversations",
  preference: "Preferences",
  project: "Projects",
  knowledge: "Knowledge",
};

/** Cheap keyword search used by both clients before any AI ranking. */
export function searchMemories(
  memories: MemoryRecord[],
  query: string,
  limit = 20,
): MemoryRecord[] {
  const q = query.toLowerCase().trim();
  if (!q) {
    return [...memories]
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }
  const terms = q.split(/\s+/).filter(Boolean);
  const scored = memories.map((m) => {
    const haystack = `${m.title} ${m.content} ${m.tags.join(" ")}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (m.title.toLowerCase().includes(term)) score += 5;
      if (m.tags.some((t) => t.toLowerCase().includes(term))) score += 3;
      if (haystack.includes(term)) score += 1;
    }
    // Pinning boosts relevance, it must not manufacture a match out of nothing.
    if (score > 0 && m.pinned) score += 1;
    return { m, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || b.m.updatedAt - a.m.updatedAt)
    .slice(0, limit)
    .map((s) => s.m);
}

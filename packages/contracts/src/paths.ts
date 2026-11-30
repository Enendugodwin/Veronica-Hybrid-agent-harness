/**
 * Firestore layout. Every document lives under `users/{uid}`, so the security rules
 * can be a single ownership check plus per-collection shape validation.
 */
export const paths = {
  profile: (uid: string) => `users/${uid}/profile/main`,
  settings: (uid: string, doc: "ai_preferences" | "privacy") =>
    `users/${uid}/settings/${doc}`,
  conversations: (uid: string) => `users/${uid}/conversations`,
  conversation: (uid: string, id: string) => `users/${uid}/conversations/${id}`,
  messages: (uid: string, conversationId: string) =>
    `users/${uid}/conversations/${conversationId}/messages`,
  message: (uid: string, conversationId: string, id: string) =>
    `users/${uid}/conversations/${conversationId}/messages/${id}`,
  memories: (uid: string) => `users/${uid}/memories`,
  memory: (uid: string, id: string) => `users/${uid}/memories/${id}`,
  tasks: (uid: string) => `users/${uid}/tasks`,
  task: (uid: string, id: string) => `users/${uid}/tasks/${id}`,
  devices: (uid: string) => `users/${uid}/devices`,
  device: (uid: string, id: string) => `users/${uid}/devices/${id}`,
} as const;

export const COLLECTIONS = {
  profile: "profile",
  settings: "settings",
  conversations: "conversations",
  messages: "messages",
  memories: "memories",
  tasks: "tasks",
  devices: "devices",
} as const;

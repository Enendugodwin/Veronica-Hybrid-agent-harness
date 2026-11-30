import type {
  ChatMessage,
  Conversation,
  DeviceRecord,
  MemoryRecord,
  VeronicaTask,
} from "@veronica/contracts";

export type Unsubscribe = () => void;

export type SettingsDoc = "ai_preferences" | "privacy";

/**
 * The persistence seam.
 *
 * Two implementations: `firestoreBackend` (shared, cross-device) and `localBackend`
 * (demo / offline-only). Both are realtime — views subscribe, they do not poll.
 */
export interface DataBackend {
  readonly kind: "firestore" | "local";

  loadSettings<T>(uid: string, doc: SettingsDoc): Promise<T | null>;
  saveSettings<T>(uid: string, doc: SettingsDoc, value: T): Promise<void>;

  watchConversations(uid: string, cb: (rows: Conversation[]) => void): Unsubscribe;
  saveConversation(conv: Conversation): Promise<void>;
  deleteConversation(uid: string, id: string): Promise<void>;

  watchMessages(
    uid: string,
    conversationId: string,
    cb: (rows: ChatMessage[]) => void,
  ): Unsubscribe;
  saveMessage(msg: ChatMessage): Promise<void>;

  watchTasks(uid: string, cb: (rows: VeronicaTask[]) => void): Unsubscribe;
  saveTask(task: VeronicaTask): Promise<void>;
  deleteTask(uid: string, id: string): Promise<void>;

  watchMemories(uid: string, cb: (rows: MemoryRecord[]) => void): Unsubscribe;
  saveMemory(memory: MemoryRecord): Promise<void>;
  deleteMemory(uid: string, id: string): Promise<void>;

  watchDevices(uid: string, cb: (rows: DeviceRecord[]) => void): Unsubscribe;
  saveDevice(device: DeviceRecord): Promise<void>;
  touchDevice(uid: string, id: string, at: number): Promise<void>;
}

export const sortConversations = (rows: Conversation[]): Conversation[] =>
  [...rows].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  );

export const sortMessages = (rows: ChatMessage[]): ChatMessage[] =>
  [...rows].sort((a, b) => a.createdAt - b.createdAt);

export const sortTasks = (rows: VeronicaTask[]): VeronicaTask[] =>
  [...rows].sort((a, b) => b.updatedAt - a.updatedAt);

export const sortMemories = (rows: MemoryRecord[]): MemoryRecord[] =>
  [...rows].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  );

export const sortDevices = (rows: DeviceRecord[]): DeviceRecord[] =>
  [...rows].sort((a, b) => b.lastActiveAt - a.lastActiveAt);

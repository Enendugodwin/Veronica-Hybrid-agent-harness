import type {
  ChatMessage,
  Conversation,
  DeviceRecord,
  MemoryRecord,
  VeronicaTask,
} from "@veronica/contracts";
import {
  sortConversations,
  sortDevices,
  sortMemories,
  sortMessages,
  sortTasks,
  type DataBackend,
  type SettingsDoc,
  type Unsubscribe,
} from "./types";

/**
 * Demo/offline backend. Persists to localStorage and behaves like a realtime store
 * via a tiny listener registry, so the UI code is identical to the Firestore path.
 */

const KEY = "veronica.local.v2";

interface LocalState {
  conversations: Record<string, Conversation[]>;
  messages: Record<string, Record<string, ChatMessage[]>>;
  tasks: Record<string, VeronicaTask[]>;
  memories: Record<string, MemoryRecord[]>;
  devices: Record<string, DeviceRecord[]>;
  settings: Record<string, unknown>;
}

const empty = (): LocalState => ({
  conversations: {},
  messages: {},
  tasks: {},
  memories: {},
  devices: {},
  settings: {},
});

function read(): LocalState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    return { ...empty(), ...(JSON.parse(raw) as Partial<LocalState>) };
  } catch {
    return empty();
  }
}

export class LocalBackend implements DataBackend {
  readonly kind = "local" as const;
  private listeners = new Set<() => void>();

  private write(state: LocalState): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("[veronica] local persistence failed (quota?)", err);
    }
    for (const fn of this.listeners) fn();
  }

  private subscribe(run: () => void): Unsubscribe {
    this.listeners.add(run);
    run();
    return () => this.listeners.delete(run);
  }

  async loadSettings<T>(uid: string, doc: SettingsDoc): Promise<T | null> {
    const v = read().settings[`${uid}/${doc}`];
    return (v as T | undefined) ?? null;
  }

  async saveSettings<T>(uid: string, doc: SettingsDoc, value: T): Promise<void> {
    const s = read();
    s.settings[`${uid}/${doc}`] = value;
    this.write(s);
  }

  watchConversations(uid: string, cb: (rows: Conversation[]) => void): Unsubscribe {
    return this.subscribe(() => cb(sortConversations(read().conversations[uid] ?? [])));
  }

  async saveConversation(conv: Conversation): Promise<void> {
    const s = read();
    const rows = s.conversations[conv.uid] ?? [];
    const i = rows.findIndex((c) => c.id === conv.id);
    if (i >= 0) rows[i] = { ...conv, version: conv.version + 1 };
    else rows.push(conv);
    s.conversations[conv.uid] = rows;
    this.write(s);
  }

  async deleteConversation(uid: string, id: string): Promise<void> {
    const s = read();
    s.conversations[uid] = (s.conversations[uid] ?? []).filter((c) => c.id !== id);
    if (s.messages[uid]) delete s.messages[uid][id];
    this.write(s);
  }

  watchMessages(
    uid: string,
    conversationId: string,
    cb: (rows: ChatMessage[]) => void,
  ): Unsubscribe {
    return this.subscribe(() =>
      cb(sortMessages(read().messages[uid]?.[conversationId] ?? [])),
    );
  }

  async saveMessage(msg: ChatMessage): Promise<void> {
    const s = read();
    const forUser = s.messages[msg.uid] ?? {};
    const rows = forUser[msg.conversationId] ?? [];
    const i = rows.findIndex((m) => m.id === msg.id);
    if (i >= 0) rows[i] = msg;
    else rows.push(msg);
    forUser[msg.conversationId] = rows;
    s.messages[msg.uid] = forUser;
    this.write(s);
  }

  watchTasks(uid: string, cb: (rows: VeronicaTask[]) => void): Unsubscribe {
    return this.subscribe(() => cb(sortTasks(read().tasks[uid] ?? [])));
  }

  async saveTask(task: VeronicaTask): Promise<void> {
    const s = read();
    const rows = s.tasks[task.uid] ?? [];
    const i = rows.findIndex((t) => t.id === task.id);
    if (i >= 0) rows[i] = task;
    else rows.push(task);
    s.tasks[task.uid] = rows;
    this.write(s);
  }

  async deleteTask(uid: string, id: string): Promise<void> {
    const s = read();
    s.tasks[uid] = (s.tasks[uid] ?? []).filter((t) => t.id !== id);
    this.write(s);
  }

  watchMemories(uid: string, cb: (rows: MemoryRecord[]) => void): Unsubscribe {
    return this.subscribe(() => cb(sortMemories(read().memories[uid] ?? [])));
  }

  async saveMemory(memory: MemoryRecord): Promise<void> {
    const s = read();
    const rows = s.memories[memory.uid] ?? [];
    const i = rows.findIndex((m) => m.id === memory.id);
    if (i >= 0) rows[i] = memory;
    else rows.push(memory);
    s.memories[memory.uid] = rows;
    this.write(s);
  }

  async deleteMemory(uid: string, id: string): Promise<void> {
    const s = read();
    s.memories[uid] = (s.memories[uid] ?? []).filter((m) => m.id !== id);
    this.write(s);
  }

  watchDevices(uid: string, cb: (rows: DeviceRecord[]) => void): Unsubscribe {
    return this.subscribe(() => cb(sortDevices(read().devices[uid] ?? [])));
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    const s = read();
    const rows = s.devices[device.uid] ?? [];
    const i = rows.findIndex((d) => d.id === device.id);
    if (i >= 0) rows[i] = device;
    else rows.push(device);
    s.devices[device.uid] = rows;
    this.write(s);
  }

  async touchDevice(uid: string, id: string, at: number): Promise<void> {
    const s = read();
    const rows = s.devices[uid] ?? [];
    const d = rows.find((x) => x.id === id);
    if (d) {
      d.lastActiveAt = at;
      this.write(s);
    }
  }

  /** Local-only: wipe everything this browser stored. */
  async wipe(uid: string): Promise<void> {
    const s = read();
    delete s.conversations[uid];
    delete s.messages[uid];
    delete s.tasks[uid];
    delete s.memories[uid];
    delete s.devices[uid];
    for (const k of Object.keys(s.settings)) {
      if (k.startsWith(`${uid}/`)) delete s.settings[k];
    }
    this.write(s);
  }
}

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import {
  paths,
  type ChatMessage,
  type Conversation,
  type DeviceRecord,
  type MemoryRecord,
  type VeronicaTask,
} from "@veronica/contracts";
import { getFirebase } from "@/firebase/client";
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
 * Cloud Firestore backend.
 *
 * Security is enforced server-side by `firebase/firestore.rules`; the client never
 * trusts itself. Reads are realtime listeners, so a task started on Web appears on
 * Android without polling.
 */

function db(): Firestore {
  const b = getFirebase();
  if (!b) throw new Error("Firestore requested but Firebase is not configured.");
  return b.db;
}

function watchCollection<T>(
  path: string,
  sort: (rows: T[]) => T[],
  cb: (rows: T[]) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db(), path),
    (snap) => cb(sort(snap.docs.map((d) => d.data() as T))),
    (err) => {
      console.error(`[veronica] firestore watch failed for ${path}`, err);
      cb([]);
    },
  );
}

export class FirestoreBackend implements DataBackend {
  readonly kind = "firestore" as const;

  async loadSettings<T>(uid: string, docName: SettingsDoc): Promise<T | null> {
    const snap = await getDoc(doc(db(), paths.settings(uid, docName)));
    return snap.exists() ? (snap.data() as T) : null;
  }

  async saveSettings<T>(uid: string, docName: SettingsDoc, value: T): Promise<void> {
    await setDoc(doc(db(), paths.settings(uid, docName)), value as Record<string, unknown>, {
      merge: true,
    });
  }

  watchConversations(uid: string, cb: (rows: Conversation[]) => void): Unsubscribe {
    return watchCollection(paths.conversations(uid), sortConversations, cb);
  }

  async saveConversation(conv: Conversation): Promise<void> {
    await setDoc(doc(db(), paths.conversation(conv.uid, conv.id)), conv, { merge: true });
  }

  async deleteConversation(uid: string, id: string): Promise<void> {
    const messages = await getDocs(collection(db(), paths.messages(uid, id)));
    const batch = writeBatch(db());
    for (const m of messages.docs) batch.delete(m.ref);
    batch.delete(doc(db(), paths.conversation(uid, id)));
    await batch.commit();
  }

  watchMessages(
    uid: string,
    conversationId: string,
    cb: (rows: ChatMessage[]) => void,
  ): Unsubscribe {
    return watchCollection(paths.messages(uid, conversationId), sortMessages, cb);
  }

  async saveMessage(msg: ChatMessage): Promise<void> {
    await setDoc(doc(db(), paths.message(msg.uid, msg.conversationId, msg.id)), msg, {
      merge: true,
    });
  }

  watchTasks(uid: string, cb: (rows: VeronicaTask[]) => void): Unsubscribe {
    return watchCollection(paths.tasks(uid), sortTasks, cb);
  }

  async saveTask(task: VeronicaTask): Promise<void> {
    await setDoc(doc(db(), paths.task(task.uid, task.id)), task, { merge: true });
  }

  async deleteTask(uid: string, id: string): Promise<void> {
    await deleteDoc(doc(db(), paths.task(uid, id)));
  }

  watchMemories(uid: string, cb: (rows: MemoryRecord[]) => void): Unsubscribe {
    return watchCollection(paths.memories(uid), sortMemories, cb);
  }

  async saveMemory(memory: MemoryRecord): Promise<void> {
    await setDoc(doc(db(), paths.memory(memory.uid, memory.id)), memory, { merge: true });
  }

  async deleteMemory(uid: string, id: string): Promise<void> {
    await deleteDoc(doc(db(), paths.memory(uid, id)));
  }

  watchDevices(uid: string, cb: (rows: DeviceRecord[]) => void): Unsubscribe {
    return watchCollection(paths.devices(uid), sortDevices, cb);
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    await setDoc(doc(db(), paths.device(device.uid, device.id)), device, { merge: true });
  }

  async touchDevice(uid: string, id: string, at: number): Promise<void> {
    await updateDoc(doc(db(), paths.device(uid, id)), { lastActiveAt: at });
  }
}

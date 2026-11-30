import { describe, expect, it } from "vitest";
import { searchMemories, type MemoryRecord } from "../src/memory";
import { resolveTaskConflict, taskProgress, type VeronicaTask } from "../src/tasks";
import { bestDeviceFor, isLive, type DeviceRecord } from "../src/devices";
import { chatMessageSchema, titleFromPrompt } from "../src/conversation";
import { paths } from "../src/paths";

const mem = (over: Partial<MemoryRecord>): MemoryRecord => ({
  id: "m1",
  uid: "u1",
  category: "preference",
  title: "Reply style",
  content: "Prefers concise answers",
  tags: ["style"],
  sensitivity: "normal",
  pinned: false,
  createdAt: 1,
  updatedAt: 1,
  ...over,
});

describe("searchMemories", () => {
  const all = [
    mem({ id: "a", title: "Coffee order", content: "Oat flat white", tags: ["food"] }),
    mem({ id: "b", title: "Deploy checklist", content: "Run migrations before deploy", tags: ["ops"] }),
    mem({ id: "c", title: "Pinned thing", content: "unrelated", pinned: true }),
  ];

  it("returns pinned first with an empty query", () => {
    expect(searchMemories(all, "")[0]?.id).toBe("c");
  });

  it("ranks title matches above body matches", () => {
    const r = searchMemories(all, "deploy");
    expect(r[0]?.id).toBe("b");
  });

  it("returns nothing for a miss", () => {
    expect(searchMemories(all, "zzzzz")).toHaveLength(0);
  });
});

const task = (over: Partial<VeronicaTask>): VeronicaTask => ({
  id: "t1",
  uid: "u1",
  title: "Research TLS",
  goal: "Research post-quantum TLS",
  agent: "research",
  status: "running",
  steps: [],
  originDeviceId: "web-1",
  createdAt: 0,
  updatedAt: 0,
  version: 1,
  ...over,
});

describe("resolveTaskConflict", () => {
  it("terminal status beats a newer non-terminal edit", () => {
    const local = task({ status: "completed", version: 2 });
    const remote = task({ status: "running", version: 9 });
    expect(resolveTaskConflict(local, remote).status).toBe("completed");
  });

  it("higher version wins otherwise", () => {
    const local = task({ version: 2, updatedAt: 500 });
    const remote = task({ version: 3, updatedAt: 100 });
    expect(resolveTaskConflict(local, remote).version).toBe(3);
  });

  it("is deterministic on a full tie", () => {
    const local = task({ originDeviceId: "aaa" });
    const remote = task({ originDeviceId: "bbb" });
    expect(resolveTaskConflict(local, remote).originDeviceId).toBe("aaa");
    expect(resolveTaskConflict(remote, local).originDeviceId).toBe("aaa");
  });
});

describe("taskProgress", () => {
  it("counts done and skipped, ignores failed", () => {
    const t = task({
      steps: [
        { id: "1", index: 0, title: "a", status: "done" },
        { id: "2", index: 1, title: "b", status: "skipped" },
        { id: "3", index: 2, title: "c", status: "failed" },
        { id: "4", index: 3, title: "d", status: "pending" },
      ],
    });
    expect(taskProgress(t)).toEqual({ done: 2, total: 4, percent: 50 });
  });

  it("is safe with no steps", () => {
    expect(taskProgress(task({})).percent).toBe(0);
  });
});

const device = (over: Partial<DeviceRecord>): DeviceRecord => ({
  id: "d1",
  uid: "u1",
  name: "Web",
  platform: "web",
  appVersion: "0.1.0",
  environment: "Chrome",
  capabilities: {
    onDeviceAI: false,
    camera: false,
    microphone: true,
    notifications: true,
    offlineQueue: true,
  },
  lastActiveAt: 1000,
  registeredAt: 0,
  ...over,
});

describe("devices", () => {
  it("only counts recent check-ins as live", () => {
    expect(isLive(device({ lastActiveAt: 1000 }), 2000)).toBe(true);
    expect(isLive(device({ lastActiveAt: 0 }), 10 * 60 * 1000)).toBe(false);
  });

  it("picks the most recently active capable device", () => {
    const a = device({ id: "a", lastActiveAt: 10, capabilities: { ...device({}).capabilities, onDeviceAI: true } });
    const b = device({ id: "b", lastActiveAt: 99, capabilities: { ...device({}).capabilities, onDeviceAI: true } });
    expect(bestDeviceFor([a, b], "onDeviceAI")?.id).toBe("b");
    expect(bestDeviceFor([a, b], "camera")).toBeUndefined();
  });
});

describe("message schema", () => {
  it("rejects a message with no device id (unattributable writes are a bug)", () => {
    const bad = chatMessageSchema.safeParse({
      id: "m",
      conversationId: "c",
      uid: "u",
      role: "user",
      text: "hi",
      source: "NONE",
      deviceId: "",
      createdAt: 1,
    });
    expect(bad.success).toBe(false);
  });

  it("truncates long titles", () => {
    expect(titleFromPrompt("x".repeat(200)).length).toBeLessThanOrEqual(60);
  });
});

describe("paths", () => {
  it("scopes everything under the user", () => {
    expect(paths.memories("u1")).toBe("users/u1/memories");
    expect(paths.message("u1", "c1", "m1")).toBe("users/u1/conversations/c1/messages/m1");
  });
});

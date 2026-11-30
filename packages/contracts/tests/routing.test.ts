import { describe, expect, it } from "vitest";
import {
  inferTaskType,
  localEligibility,
  resolveInferencePlan,
  type RoutingInput,
} from "../src/routing";
import type { InferenceMode } from "../src/inference";

const base: RoutingInput = {
  taskType: "summarize",
  requestedMode: "PREFER_ON_DEVICE",
  onDeviceAvailable: true,
  online: true,
};

const run = (patch: Partial<RoutingInput>): RoutingInput => ({ ...base, ...patch });

describe("localEligibility", () => {
  it("allows single-turn text on an available device", () => {
    expect(localEligibility(base).eligible).toBe(true);
  });

  it("refuses multi-turn chat locally", () => {
    const r = localEligibility(run({ isMultiTurn: true }));
    expect(r.eligible).toBe(false);
    expect(r.reason).toMatch(/single-turn/i);
  });

  it("refuses pdf/audio/video locally but allows images", () => {
    expect(localEligibility(run({ attachmentKinds: ["pdf"] })).eligible).toBe(false);
    expect(localEligibility(run({ attachmentKinds: ["audio"] })).eligible).toBe(false);
    expect(localEligibility(run({ attachmentKinds: ["video"] })).eligible).toBe(false);
    expect(
      localEligibility(run({ attachmentKinds: ["image"], taskType: "vision" })).eligible,
    ).toBe(true);
  });

  it("refuses when the model is absent", () => {
    expect(localEligibility(run({ onDeviceAvailable: false })).eligible).toBe(false);
  });

  it("refuses cloud-only task types with a reason", () => {
    const r = localEligibility(run({ taskType: "tool_calling" }));
    expect(r.eligible).toBe(false);
    expect(r.reason).toMatch(/tool/i);
  });
});

describe("resolveInferencePlan", () => {
  it("runs on-device when preferred and eligible", () => {
    const d = resolveInferencePlan(base);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.plan.source).toBe("ON_DEVICE");
    expect(d.plan.fellBack).toBe(false);
  });

  it("ONLY_ON_DEVICE refuses loudly instead of falling back", () => {
    const d = resolveInferencePlan(
      run({ requestedMode: "ONLY_ON_DEVICE", onDeviceAvailable: false }),
    );
    expect(d.ok).toBe(false);
    if (d.ok) return;
    expect(d.code).toBe("ON_DEVICE_UNAVAILABLE");
  });

  it("ONLY_ON_DEVICE refuses cloud-only work rather than sending it away", () => {
    const d = resolveInferencePlan(
      run({ requestedMode: "ONLY_ON_DEVICE", taskType: "research" }),
    );
    expect(d.ok).toBe(false);
    if (d.ok) return;
    expect(d.code).toBe("TASK_REQUIRES_CLOUD");
  });

  it("PREFER_ON_DEVICE falls back to cloud and says why", () => {
    const d = resolveInferencePlan(run({ onDeviceAvailable: false }));
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.plan.source).toBe("CLOUD");
    expect(d.plan.fellBack).toBe(true);
    expect(d.plan.reason).toMatch(/not available/i);
  });

  it("PREFER_ON_DEVICE offline with no local option is a hard error", () => {
    const d = resolveInferencePlan(
      run({ onDeviceAvailable: false, online: false }),
    );
    expect(d.ok).toBe(false);
    if (d.ok) return;
    expect(d.code).toBe("OFFLINE_CLOUD_UNAVAILABLE");
  });

  it("PREFER_IN_CLOUD rescues to on-device when offline but local is possible", () => {
    const d = resolveInferencePlan(
      run({ requestedMode: "PREFER_IN_CLOUD", online: false }),
    );
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.plan.source).toBe("ON_DEVICE");
    expect(d.plan.fellBack).toBe(true);
  });

  it("ONLY_IN_CLOUD offline fails", () => {
    const d = resolveInferencePlan(
      run({ requestedMode: "ONLY_IN_CLOUD", online: false }),
    );
    expect(d.ok).toBe(false);
  });

  it("never routes ONLY_ON_DEVICE to the cloud for any mode/task combination", () => {
    const tasks = ["summarize", "classify", "extract_tasks", "rewrite", "sensitive", "vision", "research", "chat", "document_analysis", "tool_calling"] as const;
    for (const taskType of tasks) {
      for (const onDeviceAvailable of [true, false]) {
        const d = resolveInferencePlan({
          taskType,
          requestedMode: "ONLY_ON_DEVICE",
          onDeviceAvailable,
          online: true,
        });
        if (d.ok) expect(d.plan.source).toBe("ON_DEVICE");
        else expect(d.ok).toBe(false);
      }
    }
  });
});

describe("inferTaskType", () => {
  const cases: Array<[string, string]> = [
    ["Summarise this thread for me", "summarize"],
    ["Classify the sentiment of this review", "classify"],
    ["Extract the action items from these notes", "extract_tasks"],
    ["Rewrite this paragraph more formally", "rewrite"],
    ["Research the latest on post-quantum TLS", "research"],
    ["Analyse this pdf contract", "document_analysis"],
    ["Hey, how are you?", "chat"],
  ];
  it.each(cases)("%s -> %s", (prompt, expected) => {
    expect(inferTaskType(prompt)).toBe(expected);
  });
});

describe("mode invariants", () => {
  const modes: InferenceMode[] = [
    "PREFER_ON_DEVICE",
    "ONLY_ON_DEVICE",
    "PREFER_IN_CLOUD",
    "ONLY_IN_CLOUD",
  ];
  it("a successful plan always names a source and a reason", () => {
    for (const requestedMode of modes) {
      for (const online of [true, false]) {
        const d = resolveInferencePlan(run({ requestedMode, online }));
        if (d.ok) {
          expect(d.plan.reason.length).toBeGreaterThan(0);
          expect(["ON_DEVICE", "CLOUD"]).toContain(d.plan.source);
        }
      }
    }
  });
});

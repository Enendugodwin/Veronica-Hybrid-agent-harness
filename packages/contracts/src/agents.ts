/**
 * Agent + tool contracts.
 *
 * The orchestrator is the only thing that plans. Specialists are tool-bound
 * executors. Nothing executes without a declared scope, and anything that leaves
 * the device or writes data outside Veronica's own store requires explicit approval.
 */

export const AGENT_IDS = [
  "orchestrator",
  "research",
  "knowledge",
  "productivity",
  "communication",
  "device",
  "security",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export const AGENT_LABELS: Record<AgentId, string> = {
  orchestrator: "Orchestrator",
  research: "Research Agent",
  knowledge: "Knowledge Agent",
  productivity: "Productivity Agent",
  communication: "Communication Agent",
  device: "Device Agent",
  security: "Security Agent",
};

export const TOOL_IDS = [
  "memory.search",
  "memory.write",
  "tasks.create",
  "tasks.update",
  "research.web",
  "docs.analyze",
  "device.info",
  "security.insights",
  "comms.draft",
] as const;

export type ToolId = (typeof TOOL_IDS)[number];

export type PermissionScope =
  | "memory.read"
  | "memory.write"
  | "tasks.write"
  | "research.web"
  | "docs.read"
  | "device.read"
  | "notifications.send";

export interface ToolDefinition {
  id: ToolId;
  label: string;
  description: string;
  agent: AgentId;
  scopes: PermissionScope[];
  /** True when the tool touches the outside world or destructive state. */
  requiresApproval: boolean;
}

export const TOOLS: Record<ToolId, ToolDefinition> = {
  "memory.search": {
    id: "memory.search",
    label: "Search memory",
    description: "Retrieve the user's own memories relevant to the goal.",
    agent: "knowledge",
    scopes: ["memory.read"],
    requiresApproval: false,
  },
  "memory.write": {
    id: "memory.write",
    label: "Save to memory",
    description: "Persist a fact, preference or project note the user approved.",
    agent: "knowledge",
    scopes: ["memory.write"],
    requiresApproval: false,
  },
  "tasks.create": {
    id: "tasks.create",
    label: "Create task",
    description: "Create a task or reminder in the shared task list.",
    agent: "productivity",
    scopes: ["tasks.write"],
    requiresApproval: false,
  },
  "tasks.update": {
    id: "tasks.update",
    label: "Update task",
    description: "Change status, steps or result of a task.",
    agent: "productivity",
    scopes: ["tasks.write"],
    requiresApproval: false,
  },
  "research.web": {
    id: "research.web",
    label: "Research (cloud)",
    description: "Run a web-backed research step using cloud Gemini grounding.",
    agent: "research",
    scopes: ["research.web"],
    requiresApproval: false,
  },
  "docs.analyze": {
    id: "docs.analyze",
    label: "Analyze document",
    description: "Read an uploaded document and extract answers.",
    agent: "knowledge",
    scopes: ["docs.read"],
    requiresApproval: false,
  },
  "device.info": {
    id: "device.info",
    label: "Device info",
    description: "Report this device's capabilities, battery, storage or version.",
    agent: "device",
    scopes: ["device.read"],
    requiresApproval: false,
  },
  "security.insights": {
    id: "security.insights",
    label: "Security insights",
    description: "Summarise local security posture and permission risks.",
    agent: "security",
    scopes: ["device.read"],
    requiresApproval: false,
  },
  "comms.draft": {
    id: "comms.draft",
    label: "Draft message",
    description: "Draft an email or message. Never sends without approval.",
    agent: "communication",
    scopes: ["notifications.send"],
    requiresApproval: true,
  },
};

export const DEFAULT_GRANTED_SCOPES: PermissionScope[] = [
  "memory.read",
  "memory.write",
  "tasks.write",
  "research.web",
  "docs.read",
  "device.read",
];

export function hasScope(tool: ToolDefinition, granted: PermissionScope[]): boolean {
  return tool.scopes.every((s) => granted.includes(s));
}

export function requiresApproval(tool: ToolDefinition, granted: PermissionScope[]): boolean {
  return tool.requiresApproval || !hasScope(tool, granted);
}

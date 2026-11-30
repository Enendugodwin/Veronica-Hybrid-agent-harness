import { cx } from "./ui";
import {
  IconChat,
  IconDevices,
  IconHome,
  IconMemory,
  IconPlus,
  IconResearch,
  IconSettings,
  IconSpark,
  IconTasks,
} from "./icons";
import { useVeronica } from "@/state/VeronicaContext";

export type NavKey =
  | "home"
  | "assistant"
  | "research"
  | "tasks"
  | "memory"
  | "devices"
  | "settings";

export const NAV_ITEMS: Array<{ key: NavKey; label: string; icon: typeof IconHome }> = [
  { key: "home", label: "Home", icon: IconHome },
  { key: "assistant", label: "Assistant", icon: IconChat },
  { key: "research", label: "Research", icon: IconResearch },
  { key: "tasks", label: "Tasks", icon: IconTasks },
  { key: "memory", label: "Memory", icon: IconMemory },
  { key: "devices", label: "Devices", icon: IconDevices },
  { key: "settings", label: "Settings", icon: IconSettings },
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-3">
      <div className="relative grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-violet-deep to-cyan-signal/70 text-white shadow-lg shadow-violet-deep/30">
        <IconSpark className="h-4 w-4" />
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-semibold tracking-[0.18em]">VERONICA</div>
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">
          personal AI layer
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  active,
  onNavigate,
  onSelectConversation,
}: {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
  onSelectConversation: (id: string) => void;
}) {
  const { newConversation, conversations, session } = useVeronica();

  return (
    <aside className="hidden w-[248px] shrink-0 flex-col border-r border-white/8 bg-ink-950/60 backdrop-blur-xl md:flex">
      <div className="py-5">
        <Brand />
      </div>

      <div className="px-3 pb-3">
        <button
          className="btn-ghost w-full justify-start"
          onClick={() => {
            void newConversation();
            onNavigate("assistant");
          }}
        >
          <IconPlus className="h-4 w-4" />
          New conversation
        </button>
      </div>

      <nav className="px-2" aria-label="Primary">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => onNavigate(key)}
            aria-current={active === key ? "page" : undefined}
            className={cx(
              "mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
              active === key
                ? "bg-white/[0.07] text-mist-100"
                : "text-mist-400 hover:bg-white/[0.04] hover:text-mist-200",
            )}
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
            {key === "tasks" ? <TaskCount /> : null}
          </button>
        ))}
      </nav>

      <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <div className="px-3 pb-1 meta">Recent</div>
        {conversations.slice(0, 12).map((c) => (
          <button
            key={c.id}
            onClick={() => {
              onSelectConversation(c.id);
              onNavigate("assistant");
            }}
            className="block w-full truncate rounded-lg px-3 py-1.5 text-left text-[13px] text-mist-400 hover:bg-white/[0.04] hover:text-mist-200"
            title={c.title}
          >
            {c.title}
          </button>
        ))}
        {conversations.length === 0 ? (
          <p className="px-3 py-2 text-xs text-mist-500">No conversations yet.</p>
        ) : null}
      </div>

      <div className="border-t border-white/8 px-3 py-3">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-full bg-white/10 font-mono text-[11px]">
            {(session?.displayName ?? "V").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs text-mist-200">{session?.displayName}</div>
            <div className="truncate font-mono text-[10px] text-mist-500">
              {session?.demo ? "demo account" : session?.email}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

function TaskCount() {
  const { tasks } = useVeronica();
  const open = tasks.filter(
    (t) => t.status === "running" || t.status === "awaiting_approval" || t.status === "planning",
  ).length;
  if (open === 0) return null;
  return (
    <span className="ml-auto rounded-full bg-violet-glow/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-glow">
      {open}
    </span>
  );
}

export function MobileNav({
  active,
  onNavigate,
}: {
  active: NavKey;
  onNavigate: (key: NavKey) => void;
}) {
  const items = NAV_ITEMS.filter((n) => n.key !== "research");
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex items-stretch justify-around border-t border-white/10 bg-ink-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      aria-label="Primary"
    >
      {items.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          onClick={() => onNavigate(key)}
          aria-current={active === key ? "page" : undefined}
          className={cx(
            "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]",
            active === key ? "text-violet-glow" : "text-mist-500",
          )}
        >
          <Icon className="h-5 w-5" />
          {label}
        </button>
      ))}
    </nav>
  );
}

import { useCallback, useState } from "react";
import { useVeronica } from "@/state/VeronicaContext";
import { Sidebar, MobileNav, type NavKey } from "@/components/Sidebar";
import { TopBar } from "@/components/TopBar";
import { ActivityDrawer, ToastHost } from "@/components/ActivityDrawer";
import { Spinner } from "@/components/ui";
import { AuthScreen } from "@/features/AuthScreen";
import { HomeView } from "@/features/HomeView";
import { AssistantView } from "@/features/AssistantView";
import { ResearchView } from "@/features/ResearchView";
import { TasksView } from "@/features/TasksView";
import { MemoryView } from "@/features/MemoryView";
import { DevicesView } from "@/features/DevicesView";
import { SettingsView } from "@/features/SettingsView";

const META: Record<NavKey, { title: string; subtitle: string }> = {
  home: { title: "Home", subtitle: "Everything Veronica is doing right now" },
  assistant: { title: "Assistant", subtitle: "One conversation, shared across your devices" },
  research: { title: "Research", subtitle: "Cloud-grounded investigation with memory context" },
  tasks: { title: "Tasks", subtitle: "Plans, steps and approvals — synced, not just chatted" },
  memory: { title: "Memory", subtitle: "What Veronica knows, and what you allow" },
  devices: { title: "Devices", subtitle: "Where Veronica is signed in and what each device can do" },
  settings: { title: "Settings", subtitle: "Inference policy, privacy and data" },
};

export function App() {
  const { session, authLoading, selectConversation, activeConversation } = useVeronica();
  const [nav, setNav] = useState<NavKey>("home");
  const [activityOpen, setActivityOpen] = useState(false);

  const navigate = useCallback((key: NavKey) => setNav(key), []);

  if (authLoading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <div className="flex items-center gap-2 text-sm text-mist-400">
          <Spinner /> Starting Veronica…
        </div>
      </div>
    );
  }

  if (!session) return <AuthScreen />;

  const meta = META[nav];
  const subtitle =
    nav === "assistant" && activeConversation
      ? `${activeConversation.title} · ${activeConversation.messageCount} messages`
      : meta.subtitle;

  return (
    <div className="flex h-dvh overflow-hidden">
      <Sidebar active={nav} onNavigate={navigate} onSelectConversation={selectConversation} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={meta.title}
          subtitle={subtitle}
          activityOpen={activityOpen}
          onToggleActivity={() => setActivityOpen((v) => !v)}
        />

        <main className="flex min-h-0 flex-1 flex-col pb-14 md:pb-0">
          {nav === "home" ? <HomeView onNavigate={navigate} /> : null}
          {nav === "assistant" ? <AssistantView /> : null}
          {nav === "research" ? <ResearchView /> : null}
          {nav === "tasks" ? <TasksView /> : null}
          {nav === "memory" ? <MemoryView /> : null}
          {nav === "devices" ? <DevicesView /> : null}
          {nav === "settings" ? <SettingsView /> : null}
        </main>
      </div>

      <MobileNav active={nav} onNavigate={navigate} />
      <ActivityDrawer open={activityOpen} onClose={() => setActivityOpen(false)} />
      <ToastHost />
    </div>
  );
}

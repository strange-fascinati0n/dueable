"use client"

import { AssistantPanel } from "@/features/assistant/components/assistant-panel"
import { NotificationBell } from "@/features/notifications/components/notification-bell"
import { CommandBar, SearchButton } from "./command-bar"
import { useShell } from "./shell-context"

export function TopBarSearch({ compact }: { compact?: boolean }) {
  return <SearchButton compact={compact} />
}

/** Ask Dueable button + panel: project pages only, and only when the assistant is configured. */
export function TopBarAssistant() {
  const { project, assistant } = useShell()
  if (!project || !assistant) return null
  // Keyed by project: switching projects starts a new, empty conversation.
  return <AssistantPanel key={project.id} />
}

export function TopBarBell() {
  return <NotificationBell />
}

export function ShellExtras() {
  return <CommandBar />
}

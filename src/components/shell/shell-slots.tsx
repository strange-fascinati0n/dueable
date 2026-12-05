"use client"

import { usePathname } from "next/navigation"
import { AskBubble, AskBubbleSpacer } from "@/features/assistant/components/ask-bubble"
import { AssistantPanel } from "@/features/assistant/components/assistant-panel"
import { NotificationBell } from "@/features/notifications/components/notification-bell"
import { CommandBar, SearchButton } from "./command-bar"
import { useShell } from "./shell-context"

export function TopBarSearch({ compact }: { compact?: boolean }) {
  return <SearchButton compact={compact} />
}

/**
 * Ask Dueable bubble + panel: project pages only, and only when the assistant is configured.
 * On the Ask page the page itself is the chat, so the panel isn't mounted there.
 */
export function AssistantSlot() {
  const { project, assistant } = useShell()
  const pathname = usePathname()
  if (!project || !assistant) return null
  const onAskPage = /^\/p\/[^/]+\/ask\/?$/.test(pathname)
  return (
    <>
      <AskBubble />
      {/* Keyed by project: each project loads its own saved conversation. */}
      {onAskPage ? null : <AssistantPanel key={project.id} />}
    </>
  )
}

export { AskBubbleSpacer }

export function TopBarBell() {
  return <NotificationBell />
}

export function ShellExtras() {
  return <CommandBar />
}

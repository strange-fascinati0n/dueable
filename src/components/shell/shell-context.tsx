"use client"

import { createContext, useCallback, useContext, useMemo, useState } from "react"
import type { MemberRole } from "@/server/db/schema"

export type ShellProject = {
  id: string
  name: string
  role: MemberRole
  archived: boolean
  /** A peer-evaluation round is open (command bar hides "Start peer evaluation"). */
  openRound?: boolean
  /** Phone "More" → Submit: the soonest deliverable the viewer still has to act on, or null. */
  submitHref?: string | null
}
export type ShellData = {
  user: { name: string; email: string; image: string | null; isAdmin: boolean; isDemo: boolean }
  projects: { id: string; name: string; role: MemberRole }[]
  project: ShellProject | null
  /** Unread notifications at render time (the bell refreshes it on navigation). */
  unread: number
  /** Ask Dueable is configured (both Cloudflare env vars set). */
  assistant?: boolean
  /** Unread chat messages in the current project at render time. */
  chatUnread?: number
}

type Ctx = ShellData & {
  commandOpen: boolean
  setCommandOpen: (open: boolean) => void
  joinOpen: boolean
  setJoinOpen: (open: boolean) => void
  notificationsOpen: boolean
  setNotificationsOpen: (open: boolean) => void
  assistantOpen: boolean
  setAssistantOpen: (open: boolean) => void
  /** A question sent from the command bar, waiting for the assistant panel to send it. */
  assistantQuestion: { id: number; text: string } | null
  askAssistant: (text: string) => void
  clearAssistantQuestion: () => void
  /** Chat badge for the current project (refreshed on navigation; the chat sets 0). */
  chatUnread: number
  setChatUnread: (n: number) => void
}

const ShellContext = createContext<Ctx | null>(null)

export function ShellProvider({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const [commandOpen, setCommandOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [assistantQuestion, setAssistantQuestion] = useState<Ctx["assistantQuestion"]>(null)
  const askAssistant = useCallback((text: string) => {
    setAssistantQuestion({ id: Date.now(), text })
    setAssistantOpen(true)
  }, [])
  const clearAssistantQuestion = useCallback(() => setAssistantQuestion(null), [])
  const [chatUnread, setChatUnread] = useState(data.chatUnread ?? 0)
  const [prevChatUnread, setPrevChatUnread] = useState(data.chatUnread ?? 0)
  if ((data.chatUnread ?? 0) !== prevChatUnread) {
    setPrevChatUnread(data.chatUnread ?? 0)
    setChatUnread(data.chatUnread ?? 0)
  }
  const value = useMemo(
    () => ({
      ...data,
      commandOpen,
      setCommandOpen,
      joinOpen,
      setJoinOpen,
      notificationsOpen,
      setNotificationsOpen,
      assistantOpen,
      setAssistantOpen,
      assistantQuestion,
      askAssistant,
      clearAssistantQuestion,
      chatUnread,
      setChatUnread,
    }),
    [
      data,
      commandOpen,
      joinOpen,
      notificationsOpen,
      assistantOpen,
      assistantQuestion,
      askAssistant,
      clearAssistantQuestion,
      chatUnread,
    ],
  )
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
}

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error("useShell must be used inside ShellProvider")
  return ctx
}

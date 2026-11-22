"use client"

import { createContext, useContext, useMemo, useState } from "react"
import type { MemberRole } from "@/server/db/schema"

export type ShellProject = {
  id: string
  name: string
  role: MemberRole
  archived: boolean
  /** A peer-evaluation round is open (command bar hides "Start peer evaluation"). */
  openRound?: boolean
}
export type ShellData = {
  user: { name: string; email: string; image: string | null; isAdmin: boolean; isDemo: boolean }
  projects: { id: string; name: string; role: MemberRole }[]
  project: ShellProject | null
  /** Unread notifications at render time (the bell refreshes it on navigation). */
  unread: number
}

type Ctx = ShellData & {
  commandOpen: boolean
  setCommandOpen: (open: boolean) => void
  joinOpen: boolean
  setJoinOpen: (open: boolean) => void
  notificationsOpen: boolean
  setNotificationsOpen: (open: boolean) => void
}

const ShellContext = createContext<Ctx | null>(null)

export function ShellProvider({ data, children }: { data: ShellData; children: React.ReactNode }) {
  const [commandOpen, setCommandOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const value = useMemo(
    () => ({
      ...data,
      commandOpen,
      setCommandOpen,
      joinOpen,
      setJoinOpen,
      notificationsOpen,
      setNotificationsOpen,
    }),
    [data, commandOpen, joinOpen, notificationsOpen],
  )
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
}

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error("useShell must be used inside ShellProvider")
  return ctx
}

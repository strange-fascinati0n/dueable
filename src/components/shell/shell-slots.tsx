"use client"

import { NotificationBell } from "@/features/notifications/components/notification-bell"
import { CommandBar, SearchButton } from "./command-bar"

export function TopBarSearch({ compact }: { compact?: boolean }) {
  return <SearchButton compact={compact} />
}

export function TopBarBell() {
  return <NotificationBell />
}

export function ShellExtras() {
  return <CommandBar />
}

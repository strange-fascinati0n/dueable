"use client"

import { CommandBar, SearchButton } from "./command-bar"

export function TopBarSearch({ compact }: { compact?: boolean }) {
  return <SearchButton compact={compact} />
}

export function ShellExtras() {
  return <CommandBar />
}

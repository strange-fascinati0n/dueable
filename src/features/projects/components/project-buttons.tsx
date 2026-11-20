"use client"

import { LogIn, Plus } from "lucide-react"
import Link from "next/link"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"

export function JoinWithCodeButton({ variant = "outline" }: { variant?: "outline" | "link" }) {
  const { setJoinOpen } = useShell()
  return (
    <Button variant={variant} onClick={() => setJoinOpen(true)}>
      {variant === "outline" ? <LogIn className="size-4" aria-hidden /> : null}
      Join with code
    </Button>
  )
}

export function NewProjectButton() {
  return (
    <Button asChild>
      <Link href="/projects/new">
        <Plus className="size-4" aria-hidden /> New project
      </Link>
    </Button>
  )
}

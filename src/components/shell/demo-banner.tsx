"use client"

import { Info, LogOut } from "lucide-react"
import Link from "next/link"
import { useSignOut } from "@/components/profile-menu"
import { Button } from "@/components/ui/button"

/** Thin bar above the header for the shared demo account. Wraps on phones; never covers content. */
export function DemoBanner() {
  const signOut = useSignOut()
  return (
    <div className="border-b bg-primary/10 text-foreground" data-banner>
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-sm">
        <Info className="size-4 shrink-0" aria-hidden />
        <p className="min-w-0 flex-1 basis-56">
          You&apos;re in the shared demo — anyone can see changes, and it resets daily.{" "}
          <Link href="/privacy" className="font-medium underline underline-offset-4">
            Privacy
          </Link>
        </p>
        <Button
          variant="outline"
          size="sm"
          className="bg-background"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4" aria-hidden /> Exit demo
        </Button>
      </div>
    </div>
  )
}

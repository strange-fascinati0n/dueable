"use client"

import { TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function PrivacyError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div
      role="alert"
      className="flex max-w-2xl flex-col items-start gap-3 rounded-xl border bg-card p-4 shadow-card"
    >
      <p className="flex items-start gap-2 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
        Your privacy settings didn&apos;t load.
      </p>
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  )
}

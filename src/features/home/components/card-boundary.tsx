"use client"

import { AlertTriangle, RotateCcw } from "lucide-react"
import { catchError, type ErrorInfo } from "next/error"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/** A failing card shows this in place; the other cards still render. "Try again" re-fetches it. */
function CardError({ className }: { className?: string }, { retry }: ErrorInfo) {
  return (
    <Card
      role="alert"
      className={cn("min-w-0 items-start gap-3 p-4 text-sm shadow-card", className)}
    >
      <p className="flex items-center gap-2">
        <AlertTriangle className="size-5 shrink-0 text-danger" aria-hidden />
        Couldn&apos;t load this card.
      </p>
      <Button type="button" variant="outline" onClick={() => retry()}>
        <RotateCcw className="size-4" aria-hidden />
        Try again
      </Button>
    </Card>
  )
}

export const CardBoundary = catchError(CardError)

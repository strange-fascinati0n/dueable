"use client"

import { Sparkles } from "lucide-react"
import { usePathname } from "next/navigation"
import { useShell } from "@/components/shell/shell-context"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { bubbleVisible } from "../service"

export const ASK_BUBBLE_ID = "ask-bubble"

function useBubbleVisible() {
  const { project, assistant } = useShell()
  const pathname = usePathname()
  const phone = useIsMobile()
  return bubbleVisible({
    pathname,
    projectId: project?.id ?? null,
    assistant: Boolean(assistant),
    phone,
  })
}

/**
 * Floating "Ask AI" button on project pages (replaces the old top-bar button). Bottom-right; on
 * phones above the bottom tab bar. Hidden while a dialog/sheet/menu is open (Radix locks body
 * scroll) and in print; never on Chat or the Ask page (see `bubbleVisible`).
 */
export function AskBubble() {
  const { setAssistantOpen } = useShell()
  if (!useBubbleVisible()) return null
  return (
    <button
      id={ASK_BUBBLE_ID}
      type="button"
      onClick={() => setAssistantOpen(true)}
      aria-label="Ask Dueable (AI)"
      className={cn(
        "fixed right-4 z-30 inline-flex items-center justify-center gap-2 rounded-full border border-ai/30 bg-card font-semibold text-ai shadow-card transition-colors duration-150 hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none print:hidden [body[data-scroll-locked]_&]:hidden",
        // Phone: 48 px round, above the bottom bar + safe area. Desktop: 44 px pill with label.
        "bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] size-12",
        "md:right-6 md:bottom-6 md:size-auto md:h-11 md:px-4",
      )}
    >
      <Sparkles className="size-5" strokeWidth={1.75} aria-hidden />
      <span className="hidden text-sm md:inline">Ask AI</span>
    </button>
  )
}

/** Room at the end of the page so the last row can scroll clear of the bubble. */
export function AskBubbleSpacer() {
  if (!useBubbleVisible()) return null
  return <div aria-hidden className="h-14 md:h-12 print:hidden" />
}

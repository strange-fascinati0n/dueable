"use client"

import { useRef } from "react"
import { useShell } from "@/components/shell/shell-context"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import { useVisualViewport } from "@/hooks/use-visual-viewport"
import { cn } from "@/lib/utils"
import { AssistantChat } from "./assistant-chat"
import { ASK_BUBBLE_ID } from "./ask-bubble"
import { useAssistantChat } from "./use-assistant-chat"

/**
 * The Ask Dueable panel (right sheet on desktop, full-height bottom sheet on phones), opened from
 * the bubble or the command bar. Not mounted on the Ask page (that page is the same chat).
 */
export function AssistantPanel() {
  const { assistantOpen: open, setAssistantOpen } = useShell()
  const isMobile = useIsMobile()
  const vv = useVisualViewport(isMobile && open)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chat = useAssistantChat({ active: open, consumeQuestions: true })

  return (
    <Sheet open={open} onOpenChange={setAssistantOpen}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          // Desktop: straight to the input. Phone: don't pop the keyboard over the chips.
          e.preventDefault()
          if (!isMobile) inputRef.current?.focus()
        }}
        onCloseAutoFocus={(e) => {
          // Back to the bubble (it opened the panel, or the command bar did).
          const bubble = document.getElementById(ASK_BUBBLE_ID)
          if (bubble) {
            e.preventDefault()
            bubble.focus()
          }
        }}
        style={isMobile && vv ? { height: vv.height - 8, bottom: vv.bottom } : undefined}
        className={cn(
          "gap-0 p-0",
          isMobile
            ? "pb-safe h-[calc(100dvh-8px)] rounded-t-xl"
            : "w-[420px]! max-w-[calc(100vw-1rem)]! sm:max-w-[420px]!",
        )}
      >
        {isMobile ? (
          <div
            aria-hidden
            className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30"
          />
        ) : null}
        <AssistantChat
          chat={chat}
          variant="sheet"
          inputRef={inputRef}
          onLink={() => setAssistantOpen(false)}
        />
      </SheetContent>
    </Sheet>
  )
}

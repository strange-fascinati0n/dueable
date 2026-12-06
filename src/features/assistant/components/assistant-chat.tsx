"use client"

import { Ellipsis, SendHorizontal, Trash2, X } from "lucide-react"
import Link from "next/link"
import { useLayoutEffect, useRef, useState } from "react"
import { AiBadge } from "@/components/ai-badge"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { SheetClose, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  answerBlocks,
  blockedText,
  clearConfirmText,
  MAX_QUESTION,
  remainingText,
  suggestedQuestions,
  TEXT,
} from "../service"
import type { AssistantChatState } from "./use-assistant-chat"

/**
 * The Ask Dueable conversation: header (title, AI badge, ⋯ → Clear my history), saved messages
 * oldest → newest with "Load earlier", chips on an empty history, composer and footer.
 * `sheet`: inside the panel (own scroll area). `page`: the Ask page (the window scrolls; the
 * composer sticks above the phone bottom bar).
 */
export function AssistantChat({
  chat,
  variant,
  inputRef,
  onLink,
}: {
  chat: AssistantChatState
  variant: "sheet" | "page"
  inputRef: React.RefObject<HTMLTextAreaElement | null>
  /** Called when a suggestion link is followed (the panel closes). */
  onLink?: () => void
}) {
  const { project } = useShell()
  const role = project!.role
  const [text, setText] = useState("")
  const [confirmOpen, setConfirmOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  /** Set before "Load earlier" prepends: keep the reader's place instead of jumping to the end. */
  const keepPlace = useRef<number | null>(null)
  const sheet = variant === "sheet"
  const scroller = () =>
    sheet ? listRef.current : (document.scrollingElement as HTMLElement | null)

  const { messages, history, pending, failed, blocked, loaded, status } = chat
  const disabled = Boolean(blocked)
  const busy = pending || history === "loading"

  useLayoutEffect(() => {
    const el = scroller()
    if (keepPlace.current !== null && el) {
      el.scrollTop += el.scrollHeight - keepPlace.current
      keepPlace.current = null
      return
    }
    endRef.current?.scrollIntoView({ block: "end" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, pending, failed])

  async function loadEarlier() {
    keepPlace.current = scroller()?.scrollHeight ?? null
    const ok = await chat.loadEarlier()
    if (!ok) keepPlace.current = null
  }

  function sendNow() {
    if (!text.trim()) return
    const q = text
    setText("")
    void chat.send(q).then((sent) => {
      if (sent === false) setText(q)
    })
  }

  const canClear = !chat.isDemo && history === "ready" && messages.length > 0

  const titleText = (
    <>
      <span className="inline-flex items-center gap-2 align-middle">
        Ask Dueable <AiBadge />
      </span>
      {sheet ? (
        <span className="font-normal text-muted-foreground max-md:hidden"> · {project!.name}</span>
      ) : null}
    </>
  )

  const header = (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1",
        sheet ? "min-h-14 border-b py-2 pr-2 pl-4" : "pb-2",
      )}
    >
      {sheet ? (
        <SheetTitle className="min-w-0 flex-1 truncate">{titleText}</SheetTitle>
      ) : (
        <h1 className="min-w-0 flex-1 truncate text-display">{titleText}</h1>
      )}
      {canClear ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="shrink-0" aria-label="More options">
              <Ellipsis className="size-5" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem
              className="whitespace-nowrap pointer-coarse:min-h-11"
              onSelect={() => setConfirmOpen(true)}
            >
              <Trash2 aria-hidden /> Clear my history
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {sheet ? (
        <SheetClose asChild>
          <Button variant="ghost" size="icon" className="shrink-0" aria-label="Close">
            <X className="size-5" aria-hidden />
          </Button>
        </SheetClose>
      ) : null}
    </div>
  )

  const showChips = messages.length === 0 && history !== "loading"

  const list = (
    <div
      ref={listRef}
      className={cn(
        "flex flex-col gap-4",
        sheet ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4" : "flex-1 py-4",
      )}
      aria-live="polite"
    >
      {chat.more && history === "ready" ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full pointer-coarse:h-11"
            disabled={chat.loadingEarlier}
            onClick={() => void loadEarlier()}
          >
            {chat.loadingEarlier ? "Loading…" : "Load earlier"}
          </Button>
        </div>
      ) : null}

      {history === "loading" ? (
        <div className="flex flex-col gap-3" role="status" aria-label="Loading your messages">
          <Skeleton className="h-9 w-2/3 self-end" />
          <Skeleton className="h-16 w-5/6" />
          <Skeleton className="h-9 w-1/2 self-end" />
        </div>
      ) : null}

      {history === "error" ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm"
          role="alert"
        >
          <span className="flex-1">{TEXT.historyError}</span>
          <Button
            variant="outline"
            size="sm"
            className="pointer-coarse:h-11"
            onClick={chat.reloadHistory}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {showChips ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{TEXT.empty}</p>
          {loaded?.empty ? (
            <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{TEXT.emptyProject}</p>
          ) : null}
          <h3 className="text-xs font-medium text-muted-foreground">Suggested</h3>
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions(role).map((q) => (
              <Button
                key={q}
                variant="outline"
                className="h-auto min-h-9 rounded-full py-1.5 text-left whitespace-normal pointer-coarse:min-h-11"
                disabled={disabled || busy}
                onClick={() => void chat.send(q)}
              >
                {q}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {messages.map((m) =>
        m.role === "user" ? (
          <div
            key={m.id}
            className="max-w-[85%] self-end rounded-lg bg-muted px-3 py-2 text-sm break-words whitespace-pre-wrap"
          >
            <span className="sr-only">You: </span>
            {m.text}
          </div>
        ) : (
          <div key={m.id} className="flex flex-col gap-2 text-sm">
            <span className="sr-only">Dueable: </span>
            <Answer text={m.text} />
            {m.suggestions.length ? (
              <div className="flex flex-wrap gap-2">
                {m.suggestions.map((s) => (
                  <Button
                    key={s.href}
                    asChild
                    variant="outline"
                    size="sm"
                    className="h-auto min-h-8 max-w-full whitespace-normal pointer-coarse:min-h-11"
                  >
                    <Link href={s.href} onClick={onLink}>
                      {s.label}
                    </Link>
                  </Button>
                ))}
              </div>
            ) : null}
            <p className="text-xs text-muted-foreground">{TEXT.footer}</p>
          </div>
        ),
      )}

      {pending ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <span>Thinking</span>
          <span className="flex gap-1" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
                style={{ animationDelay: `${i * 150}ms` }}
              />
            ))}
          </span>
          <span className="sr-only">…</span>
        </div>
      ) : null}

      {failed && !pending ? (
        <div className="flex flex-col items-start gap-2 text-sm" role="alert">
          <p>{TEXT.error}</p>
          <Button variant="outline" size="sm" className="pointer-coarse:h-11" onClick={chat.retry}>
            Try again
          </Button>
        </div>
      ) : null}
      <div ref={endRef} />
    </div>
  )

  const composer = (
    <form
      className={cn(
        "flex shrink-0 flex-col gap-2 border-t",
        sheet
          ? "p-3"
          : "sticky -mx-4 bg-background/95 px-4 pt-3 pb-3 backdrop-blur max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:mb-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0",
      )}
      onSubmit={(e) => {
        e.preventDefault()
        sendNow()
      }}
    >
      {blocked ? (
        <p className="text-sm" role="status">
          {blockedText(blocked)}
        </p>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              sendNow()
            }
          }}
          rows={1}
          maxLength={MAX_QUESTION}
          placeholder="Ask about this project…"
          aria-label="Ask about this project"
          disabled={disabled}
          className="max-h-32 min-h-11 resize-none"
        />
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Send"
          disabled={disabled || busy || !text.trim()}
        >
          <SendHorizontal className="size-5" aria-hidden />
        </Button>
      </div>
      <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
        <div className="min-h-4" aria-live="polite">
          {blocked === "app" ? null : loaded ? (
            remainingText(loaded.isDemo, loaded.remaining)
          ) : status === null ? (
            <Skeleton className="h-3 w-40" />
          ) : null}
        </div>
        <p>{chat.isDemo ? TEXT.demoNote : TEXT.historyFooter}</p>
        {loaded?.keptOut ? <p>{TEXT.keptOut}</p> : null}
      </div>
    </form>
  )

  return (
    <>
      {header}
      {list}
      {composer}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={clearConfirmText(project!.name)}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void chat.clear()}
      />
    </>
  )
}

function Answer({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 break-words">
      {answerBlocks(text).map((b, i) =>
        b.kind === "p" ? (
          <p key={i}>{b.text}</p>
        ) : b.kind === "ul" ? (
          <ul key={i} className="flex list-disc flex-col gap-1 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="flex list-decimal flex-col gap-1 pl-5">
            {b.items.map((t, j) => (
              <li key={j}>{t}</li>
            ))}
          </ol>
        ),
      )}
    </div>
  )
}

"use client"

import { RotateCcw, SendHorizontal, Sparkles, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import { askAssistant, type AssistantStatus, getAssistantStatus } from "../actions"
import {
  answerBlocks,
  type Blocked,
  blockedText,
  MAX_QUESTION,
  MAX_TURNS,
  remainingText,
  SUGGESTED,
  type Suggestion,
  TEXT,
} from "../service"

type Message =
  | { id: number; role: "user"; text: string }
  | { id: number; role: "assistant"; text: string; suggestions: Suggestion[] }

/** null = loading; "error" = couldn't load (the panel still lets you ask). */
type StatusState = AssistantStatus | "error" | null

let nextId = 1

/** Phone: size the sheet to the visible viewport so the keyboard never covers the input. */
function useVisualViewport(enabled: boolean) {
  const [box, setBox] = useState<{ height: number; bottom: number } | null>(null)
  useEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport
    if (!enabled || !vv) return
    const update = () =>
      setBox({
        height: vv.height,
        bottom: Math.max(0, window.innerHeight - vv.height - vv.offsetTop),
      })
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
    }
  }, [enabled])
  return enabled ? box : null
}

/** "Ask Dueable" top-bar button and its panel (right sheet on desktop, full bottom sheet on phones). */
export function AssistantPanel() {
  const {
    project,
    assistantOpen: open,
    setAssistantOpen,
    assistantQuestion,
    clearAssistantQuestion,
  } = useShell()
  const isMobile = useIsMobile()
  const router = useRouter()
  const vv = useVisualViewport(isMobile && open)
  const [messages, setMessages] = useState<Message[]>([])
  const [status, setStatus] = useState<StatusState>(null)
  const [blocked, setBlocked] = useState<Blocked | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [text, setText] = useState("")
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const projectId = project!.id
  const role = project!.role

  // Refresh remaining questions / limits whenever the panel opens.
  useEffect(() => {
    if (!open) return
    let alive = true
    getAssistantStatus({ projectId })
      .then((r) => {
        if (!alive) return
        if (r.ok) {
          setStatus(r.data)
          setBlocked(r.data.blocked)
        } else setStatus("error")
      })
      .catch(() => alive && setStatus("error"))
    return () => {
      alive = false
    }
  }, [open, projectId])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
  }, [messages, pending, failed])

  const send = useCallback(
    async (raw: string, base: Message[]) => {
      const question = raw.trim().slice(0, MAX_QUESTION)
      if (!question || pending || blocked) return
      // A failed question has no answer: drop its bubble before asking again (retry or a new question).
      if (failed && base.at(-1)?.role === "user") base = base.slice(0, -1)
      const history = base
        .slice(-MAX_TURNS)
        .map((m) => ({ role: m.role, text: m.text.slice(0, 2000) }))
      const userMsg: Message = { id: nextId++, role: "user", text: question }
      setMessages([...base, userMsg])
      setText("")
      setFailed(null)
      setPending(true)
      try {
        const r = await askAssistant({ projectId, question, history })
        if (!r.ok) {
          if (r.redirectTo) {
            router.push(r.redirectTo)
            return
          }
          setFailed(question)
          return
        }
        const d = r.data
        setStatus((s) => (s && s !== "error" ? { ...s, remaining: d.remaining } : s))
        if (d.kind === "blocked") {
          setBlocked(d.blocked)
          setMessages(base)
          return
        }
        setMessages([
          ...base,
          userMsg,
          { id: nextId++, role: "assistant", text: d.answer, suggestions: d.suggestions },
        ])
      } catch {
        setFailed(question)
      } finally {
        setPending(false)
      }
    },
    [blocked, failed, pending, projectId, router],
  )

  // A question typed in the command bar: send it once the panel is open.
  useEffect(() => {
    if (!open || !assistantQuestion || pending) return
    const q = assistantQuestion.text
    const h = setTimeout(() => {
      clearAssistantQuestion()
      void send(q, messages)
    }, 0)
    return () => clearTimeout(h)
  }, [open, assistantQuestion, pending, clearAssistantQuestion, send, messages])

  function retry() {
    if (!failed) return
    void send(failed, messages)
  }

  function newChat() {
    setMessages([])
    setFailed(null)
    setText("")
    inputRef.current?.focus()
  }

  const loaded = status && status !== "error" ? status : null
  const disabled = Boolean(blocked)

  const trigger = (
    <Button
      variant="ghost"
      size="icon"
      className="shrink-0 lg:w-auto lg:gap-2 lg:px-3"
      aria-label="Ask Dueable"
    >
      <Sparkles className="size-5" strokeWidth={1.5} aria-hidden />
      <span className="hidden lg:inline">Ask Dueable</span>
    </Button>
  )

  const body = (
    <>
      {isMobile ? (
        <div
          aria-hidden
          className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30"
        />
      ) : null}
      <div className="flex min-h-14 shrink-0 items-center gap-1 border-b py-2 pr-2 pl-4">
        <SheetTitle className="min-w-0 flex-1 truncate">
          Ask Dueable
          <span className="font-normal text-muted-foreground max-md:hidden">
            {" "}
            · {project!.name}
          </span>
        </SheetTitle>
        {messages.length ? (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0 pointer-coarse:h-11"
            onClick={newChat}
          >
            <RotateCcw aria-hidden /> New chat
          </Button>
        ) : null}
        <SheetClose asChild>
          <Button variant="ghost" size="icon" className="shrink-0" aria-label="Close">
            <X className="size-5" aria-hidden />
          </Button>
        </SheetClose>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{TEXT.empty}</p>
            {loaded?.empty ? (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-sm">{TEXT.emptyProject}</p>
            ) : null}
            <h3 className="text-xs font-medium text-muted-foreground">Suggested</h3>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED[role].map((q) => (
                <Button
                  key={q}
                  variant="outline"
                  className="h-auto min-h-9 rounded-full py-1.5 text-left whitespace-normal pointer-coarse:min-h-11"
                  disabled={disabled || pending}
                  onClick={() => void send(q, messages)}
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
                      <Link href={s.href} onClick={() => setAssistantOpen(false)}>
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
            <Button variant="outline" size="sm" className="pointer-coarse:h-11" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <form
        className="flex shrink-0 flex-col gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault()
          void send(text, messages)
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
                void send(text, messages)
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
            disabled={disabled || pending || !text.trim()}
          >
            <SendHorizontal className="size-5" aria-hidden />
          </Button>
        </div>
        <div className="min-h-4 text-xs text-muted-foreground" aria-live="polite">
          {blocked === "app" ? null : loaded ? (
            remainingText(loaded.isDemo, loaded.remaining)
          ) : status === null ? (
            <Skeleton className="h-3 w-40" />
          ) : null}
        </div>
      </form>
    </>
  )

  return (
    <Sheet open={open} onOpenChange={setAssistantOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          // Desktop: straight to the input. Phone: don't pop the keyboard over the chips.
          e.preventDefault()
          if (!isMobile) inputRef.current?.focus()
        }}
        style={isMobile && vv ? { height: vv.height - 8, bottom: vv.bottom } : undefined}
        className={cn(
          "gap-0 p-0",
          isMobile
            ? "pb-safe h-[calc(100dvh-8px)] rounded-t-xl"
            : "w-[420px]! max-w-[calc(100vw-1rem)]! sm:max-w-[420px]!",
        )}
      >
        {body}
      </SheetContent>
    </Sheet>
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

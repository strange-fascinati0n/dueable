"use client"

import { SendHorizontal } from "lucide-react"
import { useRef, useState } from "react"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { ChatPerson } from "../queries"
import { composerState, MESSAGE_MAX, type Picked, TOO_LONG } from "../service"

/** "@que" right before the caret (start of text or after a space). */
function mentionQuery(text: string, caret: number): { start: number; q: string } | null {
  const m = /(^|\s)@([^\s@]{0,30})$/u.exec(text.slice(0, caret))
  if (!m) return null
  return { start: caret - m[2].length - 1, q: m[2] }
}

const finePointer = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches

/**
 * Message box: grows to 5 lines; Enter sends on desktop (Shift+Enter = new line), phones send with
 * the button. Typing "@" lists active members; picking one inserts "@Name".
 */
export function Composer({
  text,
  onText,
  picked,
  onPicked,
  people,
  meId,
  error,
  onSend,
  onActivity,
  onFocusChange,
}: {
  text: string
  onText: (t: string) => void
  picked: Picked[]
  onPicked: (p: Picked[]) => void
  people: ChatPerson[]
  meId: string
  error: string | null
  onSend: () => void
  onActivity: () => void
  onFocusChange: (focused: boolean) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [query, setQuery] = useState<{ start: number; q: string } | null>(null)
  const [active, setActive] = useState(0)
  const state = composerState(text)

  const options = query
    ? people
        .filter((p) => p.id !== meId)
        .filter((p) => {
          const q = query.q.toLocaleLowerCase()
          const name = p.name.toLocaleLowerCase()
          return !q || name.startsWith(q) || name.split(/\s+/).some((w) => w.startsWith(q))
        })
        .slice(0, 6)
    : []
  const listOpen = options.length > 0

  const refreshQuery = (value: string, caret: number) => {
    setQuery(mentionQuery(value, caret))
    setActive(0)
  }

  const pick = (p: ChatPerson) => {
    if (!query) return
    const el = ref.current
    const caret = el?.selectionStart ?? text.length
    const insert = `@${p.name} `
    const next = text.slice(0, query.start) + insert + text.slice(caret)
    onText(next)
    if (!picked.some((x) => x.id === p.id)) onPicked([...picked, { id: p.id, name: p.name }])
    setQuery(null)
    requestAnimationFrame(() => {
      const pos = query.start + insert.length
      el?.focus()
      el?.setSelectionRange(pos, pos)
    })
  }

  return (
    <div className="relative flex flex-col gap-1">
      {listOpen ? (
        <ul
          role="listbox"
          id="mention-list"
          aria-label="Mention someone"
          className="absolute bottom-full left-0 z-10 mb-2 w-full max-w-xs overflow-hidden rounded-lg border bg-popover p-1 shadow-card"
        >
          {options.map((p, i) => (
            <li
              key={p.id}
              id={`mention-${p.id}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => {
                e.preventDefault()
                pick(p)
              }}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-sm md:min-h-9",
                i === active && "bg-accent",
              )}
            >
              <UserAvatar name={p.name} image={p.image} className="size-6" />
              <span className="truncate">{p.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-end gap-2">
        <Textarea
          ref={ref}
          value={text}
          rows={1}
          placeholder="Message your group"
          aria-label="Message"
          aria-invalid={state.tooLong || undefined}
          aria-describedby={error || state.tooLong ? "composer-note" : undefined}
          aria-autocomplete="list"
          aria-controls={listOpen ? "mention-list" : undefined}
          aria-activedescendant={listOpen ? `mention-${options[active]?.id}` : undefined}
          onFocus={() => onFocusChange(true)}
          onBlur={() => {
            onFocusChange(false)
            setQuery(null)
          }}
          onChange={(e) => {
            onText(e.target.value)
            onActivity()
            refreshQuery(e.target.value, e.target.selectionStart ?? e.target.value.length)
          }}
          onSelect={(e) => {
            const el = e.currentTarget
            refreshQuery(el.value, el.selectionStart ?? el.value.length)
          }}
          onKeyDown={(e) => {
            if (listOpen) {
              if (e.key === "ArrowDown") {
                e.preventDefault()
                setActive((a) => (a + 1) % options.length)
                return
              }
              if (e.key === "ArrowUp") {
                e.preventDefault()
                setActive((a) => (a - 1 + options.length) % options.length)
                return
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault()
                pick(options[active])
                return
              }
              if (e.key === "Escape") {
                e.preventDefault()
                setQuery(null)
                return
              }
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && finePointer()) {
              e.preventDefault()
              if (state.canSend) onSend()
            }
          }}
          className="max-h-[7.75rem] min-h-11 flex-1 resize-none overflow-y-auto"
        />
        <Button
          type="button"
          onClick={onSend}
          disabled={!state.canSend}
          className="h-11 shrink-0 px-4"
          aria-label="Send"
        >
          <SendHorizontal aria-hidden />
          <span className="max-sm:sr-only">Send</span>
        </Button>
      </div>
      {state.showCounter || state.tooLong || error ? (
        <div id="composer-note" className="flex items-center gap-3 px-1 text-xs" aria-live="polite">
          {state.tooLong ? (
            <span className="flex-1 text-destructive">{TOO_LONG}</span>
          ) : error ? (
            <span className="flex-1 text-destructive">{error}</span>
          ) : (
            <span className="flex-1" />
          )}
          {state.showCounter ? (
            <span
              className={cn(
                "tabular",
                state.tooLong ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {state.length.toLocaleString("en-US")}/{MESSAGE_MAX.toLocaleString("en-US")}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

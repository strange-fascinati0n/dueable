"use client"

import { Archive, ArrowDown, Pause } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyState } from "@/components/empty-state"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import { useIsMobile } from "@/hooks/use-mobile"
import { useVisualViewport } from "@/hooks/use-visual-viewport"
import { GENERIC_ERROR } from "@/server/action"
import type { MemberRole } from "@/server/db/schema"
import { editMessage, loadEarlier, removeMessage, sendMessage } from "../actions"
import type { ChatBatch, ChatMessage, ChatPerson } from "../queries"
import {
  ARCHIVED_TEXT,
  canEdit,
  canRemove,
  decodeForEdit,
  EMPTY_TEXT,
  encodeMentions,
  IDLE_STOP_MS,
  layoutMessages,
  mergeMessages,
  type Picked,
  POLL_MS,
  REMOVE_CONFIRM,
} from "../service"
import { Composer } from "./composer"
import { type ChatItem, MessageItem } from "./message-item"

const revive = (m: ChatMessage): ChatItem => ({
  ...m,
  createdAt: new Date(m.createdAt),
  editedAt: m.editedAt === null ? null : new Date(m.editedAt),
  removedAt: m.removedAt === null ? null : new Date(m.removedAt),
})

const nearBottom = () =>
  window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160

const scrollToBottom = (smooth = false) =>
  window.scrollTo({
    top: document.documentElement.scrollHeight,
    behavior: smooth ? "smooth" : "auto",
  })

let localSeq = 0

export function ChatView({
  projectId,
  me,
  archived,
  initial,
  people,
  highlight,
  serverNow,
}: {
  projectId: string
  me: { id: string; role: MemberRole }
  archived: boolean
  initial: ChatBatch & { hasMore: boolean }
  people: ChatPerson[]
  highlight: string | null
  serverNow: number
}) {
  const router = useRouter()
  const { setChatUnread } = useShell()
  const isMobile = useIsMobile()
  const [items, setItems] = useState<ChatItem[]>(() => initial.messages.map(revive))
  const [names, setNames] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(people.map((p) => [p.id, p.name])),
    ...initial.names,
  }))
  const [taskNumbers, setTaskNumbers] = useState<Set<number>>(() => new Set(initial.taskNumbers))
  const [hasMore, setHasMore] = useState(initial.hasMore)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [now, setNow] = useState(() => new Date(serverNow))
  const [text, setText] = useState("")
  const [picked, setPicked] = useState<Picked[]>([])
  const [sendError, setSendError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; text: string; picked: Picked[] } | null>(
    null,
  )
  const [savingEdit, setSavingEdit] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [highlighted, setHighlighted] = useState<string | null>(highlight)
  const [newCount, setNewCount] = useState(0)
  const [paused, setPaused] = useState(false)
  const [typing, setTyping] = useState(false)
  const vv = useVisualViewport(isMobile && typing)

  const cursor = useRef(serverNow)
  const lastActivity = useRef(0)
  // Opened from a mention: stay at that message instead of jumping to the newest.
  const stick = useRef(!highlight)
  const anchor = useRef<number | null>(null)

  // Opening the chat clears its badge (the page already marked it read).
  useEffect(() => setChatUnread(0), [setChatUnread])

  useEffect(() => {
    lastActivity.current = Date.now()
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(t)
  }, [])

  const apply = useCallback((batch: ChatBatch) => {
    setNames((n) => ({ ...n, ...batch.names }))
    if (batch.taskNumbers.length) {
      setTaskNumbers((s) => new Set([...s, ...batch.taskNumbers]))
    }
    setItems((list) => mergeMessages(list, batch.messages.map(revive)))
  }, [])

  // First paint: jump to the mentioned message (highlight 2 s) or to the newest.
  useLayoutEffect(() => {
    const el = highlight ? document.getElementById(`m-${highlight}`) : null
    if (el) el.scrollIntoView({ block: "center" })
    else scrollToBottom()
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!highlighted) return
    const t = setTimeout(() => setHighlighted(null), 2000)
    return () => clearTimeout(t)
  }, [highlighted])

  // Keep the view pinned to the bottom when new messages arrive (if it was), and keep the reading
  // position when earlier ones are added above.
  useLayoutEffect(() => {
    if (anchor.current !== null) {
      window.scrollBy(0, document.documentElement.scrollHeight - anchor.current)
      anchor.current = null
    } else if (stick.current) {
      scrollToBottom()
    }
  }, [items])

  // --- Polling -------------------------------------------------------------------------------
  const polling = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const poll = useCallback(async () => {
    if (polling.current) return
    polling.current = true
    try {
      for (let round = 0; round < 5; round++) {
        const res = await fetch(`/api/chat/${projectId}?after=${cursor.current}`, {
          cache: "no-store",
        })
        if (res.status === 404) {
          router.refresh()
          return
        }
        if (res.status === 401) {
          const body = (await res.json().catch(() => null)) as { redirectTo?: string } | null
          window.location.href = body?.redirectTo ?? "/sign-in"
          return
        }
        if (!res.ok) return
        const data = (await res.json()) as ChatBatch & { cursor: number; full: boolean }
        cursor.current = data.cursor
        if (data.messages.length) {
          const known = new Set(items.map((m) => m.id))
          const fresh = data.messages.filter((m) => !known.has(m.id) && m.authorId !== me.id)
          if (fresh.length) lastActivity.current = Date.now()
          stick.current = nearBottom()
          if (fresh.length && !stick.current) setNewCount((c) => c + fresh.length)
          apply(data)
        }
        if (!data.full) return
      }
    } catch {
      // Offline or a blip: try again next tick.
    } finally {
      polling.current = false
    }
  }, [apply, items, me.id, projectId, router])

  const pollRef = useRef(poll)
  useEffect(() => {
    pollRef.current = poll
  }, [poll])

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async function tick() {
      if (document.visibilityState !== "visible") return
      if (Date.now() - lastActivity.current > IDLE_STOP_MS) {
        setPaused(true)
        return
      }
      await pollRef.current()
      timer.current = setTimeout(tick, POLL_MS)
    }, POLL_MS)
  }, [])

  const resume = useCallback(() => {
    lastActivity.current = Date.now()
    setPaused(false)
    void pollRef.current()
    schedule()
  }, [schedule])

  useEffect(() => {
    schedule()
    const onVisibility = () => {
      if (document.visibilityState === "visible") resume()
      else if (timer.current) clearTimeout(timer.current)
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      document.removeEventListener("visibilitychange", onVisibility)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [resume, schedule])

  // Any interaction counts as activity (and wakes a paused chat).
  useEffect(() => {
    const onActivity = () => {
      lastActivity.current = Date.now()
      if (paused) resume()
    }
    const onScroll = () => {
      onActivity()
      if (nearBottom()) setNewCount(0)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("keydown", onActivity)
    window.addEventListener("pointerdown", onActivity)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("keydown", onActivity)
      window.removeEventListener("pointerdown", onActivity)
    }
  }, [paused, resume])

  // --- Sending ---------------------------------------------------------------------------------
  const deliver = useCallback(
    async (localId: string, body: string, restore: { text: string; picked: Picked[] }) => {
      try {
        const res = await sendMessage({ projectId, body })
        if (res.ok) {
          stick.current = true
          setItems((list) => list.filter((m) => m.id !== localId))
          apply(res.data)
          return
        }
        if (res.redirectTo) {
          toast.error(res.error)
          router.push(res.redirectTo)
          return
        }
        if (res.error !== GENERIC_ERROR) {
          // Known refusals (too fast, too long, archived): give the text back with the reason.
          setItems((list) => list.filter((m) => m.id !== localId))
          setText((t) => (t ? t : restore.text))
          setPicked((p) => (p.length ? p : restore.picked))
          setSendError(res.error)
          return
        }
      } catch {
        // Network error: fall through to "Not sent".
      }
      setItems((list) => list.map((m) => (m.id === localId ? { ...m, status: "failed" } : m)))
    },
    [apply, projectId, router],
  )

  const send = () => {
    const raw = text.trim()
    if (!raw) return
    const body = encodeMentions(raw, picked)
    const localId = `local-${++localSeq}`
    const restore = { text, picked }
    stick.current = true
    setItems((list) => [
      ...list,
      {
        id: localId,
        authorId: me.id,
        authorName: names[me.id] ?? "",
        authorImage: people.find((p) => p.id === me.id)?.image ?? null,
        body,
        createdAt: new Date(),
        editedAt: null,
        removedAt: null,
        removedById: null,
        status: "sending",
      },
    ])
    setText("")
    setPicked([])
    setSendError(null)
    lastActivity.current = Date.now()
    void deliver(localId, body, restore)
  }

  const retry = (m: ChatItem) => {
    if (!m.body) return
    setItems((list) => list.map((x) => (x.id === m.id ? { ...x, status: "sending" } : x)))
    void deliver(m.id, m.body, decodeForEdit(m.body, names))
  }

  // --- Edit / remove ---------------------------------------------------------------------------
  const saveEdit = async () => {
    if (!editing) return
    setSavingEdit(true)
    try {
      const res = await editMessage({
        messageId: editing.id,
        body: encodeMentions(editing.text.trim(), editing.picked),
      })
      if (res.ok) {
        apply(res.data)
        setEditing(null)
      } else {
        toast.error(res.error)
        if (res.redirectTo) router.push(res.redirectTo)
      }
    } catch {
      toast.error(GENERIC_ERROR)
    } finally {
      setSavingEdit(false)
    }
  }

  const confirmRemove = async () => {
    const id = removing
    setRemoving(null)
    if (!id) return
    try {
      const res = await removeMessage({ messageId: id })
      if (res.ok) apply(res.data)
      else {
        toast.error(res.error)
        if (res.redirectTo) router.push(res.redirectTo)
      }
    } catch {
      toast.error(GENERIC_ERROR)
    }
  }

  const earlier = async () => {
    const oldest = items.find((m) => !m.id.startsWith("local-"))
    if (!oldest) return
    setLoadingEarlier(true)
    try {
      const res = await loadEarlier({
        projectId,
        beforeMs: oldest.createdAt.getTime(),
        beforeId: oldest.id,
      })
      if (res.ok) {
        anchor.current = document.documentElement.scrollHeight
        stick.current = false
        setHasMore(res.data.hasMore)
        apply(res.data)
      } else toast.error(res.error)
    } catch {
      toast.error(GENERIC_ERROR)
    } finally {
      setLoadingEarlier(false)
    }
  }

  const laidOut = useMemo(() => layoutMessages(items, now), [items, now])
  const token = `@{${me.id}}`

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col max-md:-mb-24 md:-mb-6">
      <div className="flex items-center gap-3 pb-2">
        <h1 className="flex-1 text-display">Chat</h1>
      </div>

      <div className="flex flex-1 flex-col pb-4" aria-label="Messages" role="log">
        {hasMore ? (
          <div className="flex justify-center py-2">
            <Button variant="outline" onClick={earlier} disabled={loadingEarlier}>
              {loadingEarlier ? "Loading…" : "Load earlier"}
            </Button>
          </div>
        ) : null}
        {items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState title={EMPTY_TEXT} />
          </div>
        ) : null}
        {laidOut.map(({ item: m, day, first }) => {
          const own = m.authorId === me.id
          return (
            <div key={m.id}>
              {day ? (
                <div className="my-4 flex items-center gap-3" role="separator" aria-label={day}>
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs font-medium text-muted-foreground">{day}</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              ) : null}
              <MessageItem
                m={m}
                first={first}
                own={own}
                mentionsMe={Boolean(m.body?.includes(token))}
                highlighted={highlighted === m.id}
                canEdit={!m.status && canEdit(m, me.id, archived, now)}
                canRemove={!m.status && canRemove(m, me.id, me.role, archived)}
                editing={editing?.id === m.id}
                editText={editing?.id === m.id ? editing.text : ""}
                names={names}
                taskNumbers={taskNumbers}
                projectId={projectId}
                meId={me.id}
                saving={savingEdit}
                onEditStart={() =>
                  m.body && setEditing({ id: m.id, ...decodeForEdit(m.body, names) })
                }
                onEditChange={(t) => setEditing((e) => (e ? { ...e, text: t } : e))}
                onEditSave={saveEdit}
                onEditCancel={() => setEditing(null)}
                onRemove={() => setRemoving(m.id)}
                onRetry={() => retry(m)}
              />
            </div>
          )
        })}
      </div>

      <div
        className="sticky -mx-4 border-t bg-background/95 px-4 pt-3 pb-3 backdrop-blur max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:mb-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0"
        style={vv && vv.bottom > 0 ? { bottom: vv.bottom } : undefined}
      >
        {newCount > 0 ? (
          <div className="pointer-events-none absolute inset-x-0 -top-14 flex justify-center">
            <Button
              size="sm"
              className="pointer-events-auto h-9 rounded-full shadow-card pointer-coarse:h-11"
              onClick={() => {
                setNewCount(0)
                scrollToBottom(true)
              }}
            >
              <ArrowDown aria-hidden /> New messages
            </Button>
          </div>
        ) : null}
        {paused ? (
          <button
            type="button"
            onClick={resume}
            className="mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-muted text-sm text-muted-foreground md:min-h-9"
          >
            <Pause className="size-4" aria-hidden /> Paused. Tap to refresh.
          </button>
        ) : null}
        {archived ? (
          <p className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
            <Archive className="size-4" aria-hidden />
            {ARCHIVED_TEXT}
          </p>
        ) : (
          <Composer
            text={text}
            onText={(t) => {
              setText(t)
              if (sendError) setSendError(null)
            }}
            picked={picked}
            onPicked={setPicked}
            people={people}
            meId={me.id}
            error={sendError}
            onSend={send}
            onActivity={() => {
              lastActivity.current = Date.now()
            }}
            onFocusChange={setTyping}
          />
        )}
      </div>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={REMOVE_CONFIRM}
        description="Everyone in the project will see that it was removed."
        confirmLabel="Remove"
        destructive
        onConfirm={confirmRemove}
      />
    </div>
  )
}

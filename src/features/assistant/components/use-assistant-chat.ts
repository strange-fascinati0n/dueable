"use client"

import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useShell } from "@/components/shell/shell-context"
import {
  askAssistant,
  type AssistantStatus,
  clearAssistantHistory,
  getAssistantHistory,
  getAssistantStatus,
} from "../actions"
import { type Blocked, MAX_QUESTION, type Suggestion, TEXT } from "../service"

export type ChatMsg = {
  id: string
  role: "user" | "assistant"
  text: string
  suggestions: Suggestion[]
}

/** null = loading; "error" = couldn't load (asking still works). */
type StatusState = AssistantStatus | "error" | null
/** idle = not asked yet (demo, or never opened). */
type HistoryState = "idle" | "loading" | "ready" | "error"

let localId = 1

/**
 * One conversation per person per project: state for the panel and the Ask page. History is read
 * from the server every time `active` turns on (the demo keeps only what's on screen).
 */
export function useAssistantChat({
  active,
  consumeQuestions,
}: {
  active: boolean
  /** This instance sends questions typed in the command bar. */
  consumeQuestions: boolean
}) {
  const { project, user, assistantQuestion, clearAssistantQuestion } = useShell()
  const router = useRouter()
  const projectId = project!.id
  const isDemo = user.isDemo
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [historyRaw, setHistory] = useState<HistoryState>("idle")
  // Not fetched yet while open = loading (set in render, not in the effect).
  const history: HistoryState = historyRaw === "idle" && active && !isDemo ? "loading" : historyRaw
  const [more, setMore] = useState(false)
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [status, setStatus] = useState<StatusState>(null)
  const [blocked, setBlocked] = useState<Blocked | null>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const [reloadKey, setReloadKey] = useState(0)

  // Remaining questions / limits whenever it opens.
  useEffect(() => {
    if (!active) return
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
  }, [active, projectId])

  // Saved history whenever it opens (a silent refresh when messages are already showing).
  useEffect(() => {
    if (!active || isDemo) return
    let alive = true
    getAssistantHistory({ projectId })
      .then((r) => {
        if (!alive) return
        if (!r.ok) {
          setHistory((h) => (h === "ready" ? h : "error"))
          return
        }
        if (pendingRef.current) return // a question is on its way; keep what's on screen
        setMessages(r.data.messages)
        setMore(r.data.more)
        setFailed(null)
        setHistory("ready")
      })
      .catch(() => alive && setHistory((h) => (h === "ready" ? h : "error")))
    return () => {
      alive = false
    }
  }, [active, isDemo, projectId, reloadKey])

  const reloadHistory = useCallback(() => {
    setHistory("idle")
    setReloadKey((k) => k + 1)
  }, [])

  const loadEarlier = useCallback(async () => {
    const oldest = messages.find((m) => !m.id.startsWith("local-"))
    if (!oldest || loadingEarlier) return false
    setLoadingEarlier(true)
    try {
      const r = await getAssistantHistory({ projectId, before: oldest.id })
      if (!r.ok) {
        toast.error(TEXT.historyError)
        return false
      }
      setMessages((prev) => [...r.data.messages, ...prev])
      setMore(r.data.more)
      return true
    } catch {
      toast.error(TEXT.historyError)
      return false
    } finally {
      setLoadingEarlier(false)
    }
  }, [loadingEarlier, messages, projectId])

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim().slice(0, MAX_QUESTION)
      if (!question || pendingRef.current || blocked || history === "loading") return false
      const tempId = `local-${localId++}`
      // A failed question has no answer: drop its bubble before asking again.
      setMessages((prev) => {
        const base = failed && prev.at(-1)?.role === "user" ? prev.slice(0, -1) : prev
        return [...base, { id: tempId, role: "user", text: question, suggestions: [] }]
      })
      setFailed(null)
      setPending(true)
      pendingRef.current = true
      try {
        const r = await askAssistant({ projectId, question })
        if (!r.ok) {
          if (r.redirectTo) {
            router.push(r.redirectTo)
            return true
          }
          setFailed(question)
          return true
        }
        const d = r.data
        setStatus((s) => (s && s !== "error" ? { ...s, remaining: d.remaining } : s))
        if (d.kind === "blocked") {
          setBlocked(d.blocked)
          setMessages((prev) => prev.filter((m) => m.id !== tempId))
          return true
        }
        setMessages((prev) => [
          ...prev.map((m) => (m.id === tempId && d.ids ? { ...m, id: d.ids.question } : m)),
          {
            id: d.ids?.answer ?? `local-${localId++}`,
            role: "assistant",
            text: d.answer,
            suggestions: d.suggestions,
          },
        ])
        return true
      } catch {
        setFailed(question)
        return true
      } finally {
        setPending(false)
        pendingRef.current = false
      }
    },
    [blocked, failed, history, projectId, router],
  )

  // A question typed in the command bar: sent once open and the history is in.
  useEffect(() => {
    if (!active || !consumeQuestions || !assistantQuestion || pending) return
    if (history === "loading") return
    const q = assistantQuestion.text
    const h = setTimeout(() => {
      clearAssistantQuestion()
      void send(q)
    }, 0)
    return () => clearTimeout(h)
  }, [active, consumeQuestions, assistantQuestion, pending, history, clearAssistantQuestion, send])

  const retry = useCallback(() => {
    if (failed) void send(failed)
  }, [failed, send])

  const clear = useCallback(async () => {
    try {
      const r = await clearAssistantHistory({ projectId })
      if (!r.ok) {
        toast.error(r.error)
        return
      }
      setMessages([])
      setMore(false)
      setFailed(null)
      toast.success(TEXT.cleared)
    } catch {
      toast.error("Couldn't clear your history. Try again.")
    }
  }, [projectId])

  return {
    projectId,
    isDemo,
    messages,
    history,
    more,
    loadingEarlier,
    status,
    loaded: status && status !== "error" ? status : null,
    blocked,
    pending,
    failed,
    send,
    retry,
    loadEarlier,
    reloadHistory,
    clear,
  }
}

export type AssistantChatState = ReturnType<typeof useAssistantChat>

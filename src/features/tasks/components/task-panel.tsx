"use client"

import { Archive, Check, ExternalLink, Link2, Loader2, Send, Undo2, X } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { formatDate, formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { TaskPriority, TaskStatus } from "@/server/db/schema"
import {
  addChecklistItem,
  addComment,
  addLink,
  moveTask,
  removeLink,
  setChecklistItemArchived,
  setTaskArchived,
  toggleChecklistItem,
  updateTask,
} from "../actions"
import { RiskLevelPill } from "@/features/copilot/components/risk-pill"
import { panelTagText, type Tag } from "@/features/copilot/warnings"
import type { TaskDetail } from "../queries"
import {
  allowedStatuses,
  canArchiveTask,
  canEditTask,
  HTTPS_ONLY,
  MEMBER_DONE_HINT,
  PRIORITY_LABEL,
  readOnlyNote,
  STATUS_LABEL,
  STATUSES,
  validateLink,
} from "../service"
import { nativeSelect } from "./new-task-dialog"
import { DueChip } from "./task-meta"
import type { Assignable, Viewer } from "./tasks-view"

type Result = { ok: true; data?: unknown } | { ok: false; error: string; redirectTo?: string }

export function TaskPanel({
  detail,
  viewer,
  members,
  readOnly,
  today,
  risk = null,
}: {
  detail: TaskDetail | null
  viewer: Viewer
  members: Assignable[]
  readOnly: boolean
  today: string
  /** From copilot/warnings taskTag (null: Done, or a Member looking at someone else's task). */
  risk?: Tag | null
}) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const [, start] = useTransition()
  const [savedHint, setSavedHint] = useState(false)

  function close() {
    const next = new URLSearchParams(sp.toString())
    next.delete("task")
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  function run(fn: () => Promise<Result>, opts: { success?: string; after?: () => void } = {}) {
    start(async () => {
      const res = await fn()
      if (!res.ok) {
        toast.error(res.error)
        if (res.redirectTo) router.push(res.redirectTo)
        return
      }
      if (opts.success) toast.success(opts.success)
      opts.after?.()
      router.refresh()
    })
  }

  const open = Boolean(detail)
  const t = detail?.task
  const editable = Boolean(t) && !readOnly && canEditTask(viewer.role, t!, viewer.id)
  const statuses = t && !readOnly ? allowedStatuses(viewer.role, t, viewer.id) : []
  const note = t
    ? readOnlyNote(viewer.role, t, viewer.id, detail?.assigneeName ?? detail?.creatorName ?? null)
    : null
  const canArchive = Boolean(t) && !readOnly && canArchiveTask(viewer.role, t!, viewer.id)
  const assignOptions =
    viewer.role === "leader" ? members : members.filter((m) => m.id === viewer.id)
  const memberOwnNotDone = viewer.role === "member" && statuses.length > 0

  return (
    <Sheet open={open} onOpenChange={(o) => !o && close()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-[480px]">
        {t && detail ? (
          <>
            <SheetHeader className="sticky top-0 z-10 flex-row flex-wrap items-center gap-2 border-b bg-popover px-4 py-3 pr-12">
              <SheetTitle className="tabular text-sm font-semibold text-muted-foreground">
                #{t.number}
              </SheetTitle>
              <SheetDescription className="sr-only">Task details</SheetDescription>
              {statuses.length > 0 ? (
                <select
                  aria-label="Status"
                  value={t.status}
                  className={cn(nativeSelect, "h-8 w-auto")}
                  onChange={(e) =>
                    run(() => moveTask({ taskId: t.id, status: e.target.value as TaskStatus }))
                  }
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s} disabled={!statuses.includes(s) && s !== t.status}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm">{STATUS_LABEL[t.status]}</span>
              )}
              {viewer.role === "leader" && !readOnly && t.status === "for_review" ? (
                <div className="ml-auto flex gap-2">
                  <Button
                    size="sm"
                    className="bg-success text-white hover:bg-success/90"
                    onClick={() =>
                      run(() => moveTask({ taskId: t.id, status: "done" }), {
                        success: `Moved #${t.number} to Done`,
                      })
                    }
                  >
                    <Check className="size-4" aria-hidden /> Mark done
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      run(() => moveTask({ taskId: t.id, status: "in_progress" }), {
                        success: `Moved #${t.number} to In progress`,
                      })
                    }
                  >
                    <Undo2 className="size-4" aria-hidden /> Send back
                  </Button>
                </div>
              ) : null}
            </SheetHeader>

            <div className="flex flex-col gap-6 p-4">
              {memberOwnNotDone ? (
                <p className="-mt-3 text-xs text-muted-foreground">{MEMBER_DONE_HINT}</p>
              ) : null}

              <div className="flex flex-col gap-2">
                {editable ? (
                  <Textarea
                    key={`title-${t.id}-${t.updatedAt.toString()}`}
                    aria-label="Title"
                    defaultValue={t.title}
                    maxLength={120}
                    rows={2}
                    className="min-h-0 resize-none border-transparent px-1 text-title font-semibold shadow-none focus-visible:border-input"
                    onBlur={(e) => {
                      const v = e.currentTarget.value.trim()
                      if (v && v !== t.title) run(() => updateTask({ taskId: t.id, title: v }))
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        e.currentTarget.blur()
                      }
                    }}
                  />
                ) : (
                  <h2 className="text-title break-words">{t.title}</h2>
                )}
                {note && !readOnly ? <p className="text-sm text-muted-foreground">{note}</p> : null}
              </div>

              <dl className="grid grid-cols-[96px_1fr] items-center gap-x-3 gap-y-3 text-sm">
                <dt className="text-muted-foreground">Assignee</dt>
                <dd className="min-w-0">
                  {editable ? (
                    <select
                      aria-label="Assignee"
                      value={t.assigneeId ?? ""}
                      className={nativeSelect}
                      onChange={(e) =>
                        run(() => updateTask({ taskId: t.id, assigneeId: e.target.value || null }))
                      }
                    >
                      <option value="">Unassigned</option>
                      {assignOptions.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                      {t.assigneeId && !assignOptions.some((m) => m.id === t.assigneeId) ? (
                        <option value={t.assigneeId}>{detail.assigneeName}</option>
                      ) : null}
                    </select>
                  ) : (
                    <span className="flex min-w-0 items-center gap-2">
                      {detail.assigneeName ? (
                        <UserAvatar
                          name={detail.assigneeName}
                          image={detail.assigneeImage}
                          className="size-6"
                        />
                      ) : null}
                      <span
                        className={cn("truncate", !detail.assigneeName && "text-muted-foreground")}
                      >
                        {detail.assigneeName ?? "Unassigned"}
                      </span>
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Due date</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  {editable ? (
                    <>
                      <Input
                        key={`due-${t.dueDate}`}
                        type="date"
                        aria-label="Due date"
                        defaultValue={t.dueDate ?? ""}
                        className="w-auto"
                        onChange={(e) => {
                          const v = e.currentTarget.value
                          if (v && v !== t.dueDate)
                            run(() => updateTask({ taskId: t.id, dueDate: v }))
                        }}
                      />
                      {t.dueDate ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => run(() => updateTask({ taskId: t.id, dueDate: null }))}
                        >
                          Clear
                        </Button>
                      ) : null}
                    </>
                  ) : t.dueDate ? (
                    <DueChip dueDate={t.dueDate} status={t.status} today={today} />
                  ) : (
                    <span className="text-muted-foreground">No due date</span>
                  )}
                </dd>
                {risk ? (
                  <>
                    <dt className="text-muted-foreground">Risk</dt>
                    <dd
                      className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1"
                      aria-label={panelTagText(risk)}
                    >
                      <RiskLevelPill level={risk.level} short />
                      {risk.reason ? (
                        <span className="min-w-0 break-words text-muted-foreground">
                          · {risk.reason}
                        </span>
                      ) : null}
                    </dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">Priority</dt>
                <dd>
                  {editable ? (
                    <select
                      aria-label="Priority"
                      value={t.priority}
                      className={nativeSelect}
                      onChange={(e) =>
                        run(() =>
                          updateTask({ taskId: t.id, priority: e.target.value as TaskPriority }),
                        )
                      }
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  ) : (
                    PRIORITY_LABEL[t.priority]
                  )}
                </dd>
              </dl>

              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="task-desc">Description</Label>
                  {savedHint ? <span className="text-xs text-success">Saved</span> : null}
                </div>
                {editable ? (
                  <Textarea
                    id="task-desc"
                    key={`desc-${t.id}`}
                    defaultValue={t.description ?? ""}
                    maxLength={5000}
                    rows={4}
                    placeholder="Add details…"
                    onBlur={(e) => {
                      const v = e.currentTarget.value
                      if (v !== (t.description ?? "")) {
                        run(() => updateTask({ taskId: t.id, description: v }), {
                          after: () => {
                            setSavedHint(true)
                            setTimeout(() => setSavedHint(false), 2000)
                          },
                        })
                      }
                    }}
                  />
                ) : (
                  <p
                    className={cn(
                      "text-sm break-words whitespace-pre-wrap",
                      !t.description && "text-muted-foreground",
                    )}
                  >
                    {t.description || "No description."}
                  </p>
                )}
              </section>

              <Subtasks detail={detail} editable={editable} run={run} />
              <Links detail={detail} editable={editable} run={run} />
              <Comments detail={detail} canComment={!readOnly} run={run} />

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-xs text-muted-foreground">
                <span className="min-w-0 truncate">
                  Created by {detail.creatorName} · {formatDate(t.createdAt)}
                </span>
                {canArchive ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      close()
                      run(() => setTaskArchived({ taskId: t.id, archived: true }), {
                        after: () =>
                          toast("Task archived", {
                            duration: 5000,
                            action: {
                              label: "Undo",
                              onClick: () =>
                                run(() => setTaskArchived({ taskId: t.id, archived: false })),
                            },
                          }),
                      })
                    }}
                  >
                    <Archive className="size-4" aria-hidden /> Archive task
                  </Button>
                ) : null}
              </footer>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

type Run = (fn: () => Promise<Result>, opts?: { success?: string; after?: () => void }) => void

function Subtasks({ detail, editable, run }: { detail: TaskDetail; editable: boolean; run: Run }) {
  const [text, setText] = useState("")
  const items = detail.checklist
  const done = items.filter((i) => i.doneAt).length
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        Subtasks{" "}
        {items.length ? (
          <span className="tabular font-normal text-muted-foreground">
            {done}/{items.length}
          </span>
        ) : null}
      </h3>
      <ul className="flex flex-col">
        {items.map((i) => (
          <li key={i.id} className="group flex min-h-10 items-center gap-3">
            <Checkbox
              checked={Boolean(i.doneAt)}
              disabled={!editable}
              aria-label={i.text}
              onCheckedChange={(v) =>
                run(() => toggleChecklistItem({ itemId: i.id, done: v === true }))
              }
            />
            <span
              className={cn(
                "min-w-0 flex-1 text-sm break-words",
                i.doneAt && "text-muted-foreground line-through",
              )}
            >
              {i.text}
            </span>
            {editable ? (
              <Button
                variant="ghost"
                size="icon"
                className="opacity-60 group-hover:opacity-100"
                aria-label={`Remove subtask ${i.text}`}
                onClick={() =>
                  run(() => setChecklistItemArchived({ itemId: i.id, archived: true }), {
                    after: () =>
                      toast("Subtask removed", {
                        duration: 5000,
                        action: {
                          label: "Undo",
                          onClick: () =>
                            run(() => setChecklistItemArchived({ itemId: i.id, archived: false })),
                        },
                      }),
                  })
                }
              >
                <X className="size-4" aria-hidden />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable ? (
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          placeholder="Add a subtask and press Enter"
          aria-label="Add a subtask"
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) {
              e.preventDefault()
              const v = text.trim()
              setText("")
              run(() => addChecklistItem({ taskId: detail.task.id, text: v }))
            }
          }}
        />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No subtasks.</p>
      ) : null}
    </section>
  )
}

function Links({ detail, editable, run }: { detail: TaskDetail; editable: boolean; run: Run }) {
  const [url, setUrl] = useState("")
  const [label, setLabel] = useState("")
  const [error, setError] = useState<string | null>(null)
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Links</h3>
      <ul className="flex flex-col gap-1">
        {detail.links.map((l) => (
          <li key={l.id} className="flex min-h-10 items-center gap-2">
            <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 truncate text-sm text-primary underline-offset-4 hover:underline"
              title={l.url}
            >
              {l.label}
              <ExternalLink className="ml-1 inline size-3" aria-hidden />
            </a>
            {editable ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove link ${l.label}`}
                onClick={() => run(() => removeLink({ linkId: l.id }))}
              >
                <X className="size-4" aria-hidden />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {editable ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const check = validateLink(url, label)
            if (!check.ok) {
              setError(HTTPS_ONLY)
              return
            }
            setError(null)
            run(() => addLink({ taskId: detail.task.id, url, label: label || null }), {
              after: () => {
                setUrl("")
                setLabel("")
              },
            })
          }}
        >
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
            aria-label="Link URL"
            inputMode="url"
          />
          <div className="flex gap-2">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (optional)"
              aria-label="Link label"
              maxLength={80}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="outline" disabled={!url.trim()}>
              Add link
            </Button>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Make sure the file is shared with your group.
          </p>
        </form>
      ) : detail.links.length === 0 ? (
        <p className="text-sm text-muted-foreground">No links.</p>
      ) : null}
    </section>
  )
}

function Comments({
  detail,
  canComment,
  run,
}: {
  detail: TaskDetail
  canComment: boolean
  run: Run
}) {
  const [body, setBody] = useState("")
  const [sending, setSending] = useState(false)
  const send = () => {
    const v = body.trim()
    if (!v) return
    setSending(true)
    run(() => addComment({ taskId: detail.task.id, body: v }), {
      after: () => {
        setBody("")
        setSending(false)
      },
    })
    setTimeout(() => setSending(false), 4000)
  }
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Comments</h3>
      {detail.comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      ) : null}
      <ul className="flex flex-col gap-4">
        {detail.comments.map((c) => (
          <li key={c.id} className="flex gap-3">
            <UserAvatar name={c.authorName} image={c.authorImage} className="size-7" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex min-w-0 items-baseline gap-2 text-xs">
                <span className="truncate font-semibold" title={c.authorName}>
                  {c.authorName}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {formatRelative(new Date(c.createdAt))}
                </span>
              </span>
              <p className="text-sm break-words whitespace-pre-wrap">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {canComment ? (
        <div className="flex flex-col gap-2">
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a comment…"
            aria-label="Write a comment"
            maxLength={2000}
            rows={2}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                send()
              }
            }}
          />
          <Button className="self-end" size="sm" onClick={send} disabled={!body.trim() || sending}>
            {sending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
            Comment
          </Button>
        </div>
      ) : null}
    </section>
  )
}

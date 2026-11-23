"use client"

import { CircleAlert, MoreHorizontal } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { formatTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { composerState, removedLabel, SEND_FAILED, segments, TOO_LONG } from "../service"

/** A message in the open chat (times as Dates; local ones are sending or failed). */
export type ChatItem = {
  id: string
  authorId: string
  authorName: string
  authorImage: string | null
  body: string | null
  createdAt: Date
  editedAt: Date | null
  removedAt: Date | null
  removedById: string | null
  /** Local only: optimistic message state. */
  status?: "sending" | "failed"
}

export function MessageText({
  body,
  names,
  taskNumbers,
  projectId,
  meId,
}: {
  body: string
  names: Record<string, string>
  taskNumbers: ReadonlySet<number>
  projectId: string
  meId: string
}) {
  return (
    <>
      {segments(body, { names, taskNumbers }).map((s, i) => {
        switch (s.type) {
          case "link":
            return (
              <a
                key={i}
                href={s.href}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all underline underline-offset-2"
              >
                {s.text}
              </a>
            )
          case "task":
            return (
              <Link
                key={i}
                href={`/p/${projectId}/tasks?task=${s.number}`}
                className="font-medium underline underline-offset-2"
              >
                {s.text}
              </Link>
            )
          case "mention":
            return (
              <span key={i} className={cn("font-semibold", s.userId === meId && "underline")}>
                {s.text}
              </span>
            )
          default:
            return <span key={i}>{s.text}</span>
        }
      })}
    </>
  )
}

export function MessageItem({
  m,
  first,
  own,
  mentionsMe,
  highlighted,
  canEdit,
  canRemove,
  editing,
  editText,
  names,
  taskNumbers,
  projectId,
  meId,
  onEditStart,
  onEditChange,
  onEditSave,
  onEditCancel,
  onRemove,
  onRetry,
  saving,
}: {
  m: ChatItem
  first: boolean
  own: boolean
  mentionsMe: boolean
  highlighted: boolean
  canEdit: boolean
  canRemove: boolean
  editing: boolean
  editText: string
  names: Record<string, string>
  taskNumbers: ReadonlySet<number>
  projectId: string
  meId: string
  onEditStart: () => void
  onEditChange: (text: string) => void
  onEditSave: () => void
  onEditCancel: () => void
  onRemove: () => void
  onRetry: () => void
  saving: boolean
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const removed = Boolean(m.removedAt)
  const hasMenu = !m.status && !removed && !editing && (canEdit || canRemove)
  const edit = composerState(editText)

  return (
    <div
      id={`m-${m.id}`}
      data-highlighted={highlighted || undefined}
      className={cn(
        "group flex scroll-mt-24 gap-2 rounded-lg px-1 transition-colors duration-700",
        own ? "flex-row-reverse" : "flex-row",
        first ? "mt-3" : "mt-0.5",
        highlighted && "bg-primary/10",
      )}
    >
      {own ? null : (
        <div className="w-8 shrink-0">
          {first ? (
            <UserAvatar name={m.authorName} image={m.authorImage} className="size-8" />
          ) : null}
        </div>
      )}
      <div className={cn("flex max-w-[85%] min-w-0 flex-col md:max-w-[70%]", own && "items-end")}>
        {first ? (
          <div
            className={cn(
              "mb-0.5 flex items-baseline gap-2 px-1 text-xs text-muted-foreground",
              own && "flex-row-reverse",
            )}
          >
            {own ? null : (
              <span className="truncate font-medium text-foreground">{m.authorName}</span>
            )}
            <time dateTime={m.createdAt.toISOString()} className="tabular shrink-0">
              {formatTime(m.createdAt)}
            </time>
          </div>
        ) : null}
        <div className={cn("flex items-center gap-1", own && "flex-row-reverse")}>
          {editing ? (
            <div className="flex w-[min(36rem,80vw)] flex-col gap-2">
              <Textarea
                value={editText}
                autoFocus
                aria-label="Edit message"
                aria-invalid={edit.tooLong || undefined}
                onChange={(e) => onEditChange(e.target.value)}
                onFocus={(e) => {
                  // Keep Save/Cancel clear of the sticky composer.
                  const box = e.currentTarget.closest("[id^='m-']")
                  box?.scrollIntoView({ block: "center" })
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onEditCancel()
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    window.matchMedia("(pointer: fine)").matches
                  ) {
                    e.preventDefault()
                    if (edit.canSend && !saving) onEditSave()
                  }
                }}
                className="max-h-40 min-h-11 resize-none"
              />
              {edit.tooLong ? <p className="text-xs text-destructive">{TOO_LONG}</p> : null}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={onEditCancel}>
                  Cancel
                </Button>
                <Button onClick={onEditSave} disabled={!edit.canSend || saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "min-w-0 rounded-2xl px-3 py-2 text-sm break-words whitespace-pre-wrap",
                removed
                  ? "border border-dashed bg-transparent text-muted-foreground italic"
                  : own
                    ? "bg-primary text-primary-foreground"
                    : "border bg-card",
                mentionsMe && !removed && !own && "border-primary/50 bg-primary/5",
                m.status === "sending" && "opacity-60",
              )}
            >
              {removed ? (
                removedLabel(m)
              ) : (
                <MessageText
                  body={m.body ?? ""}
                  names={names}
                  taskNumbers={taskNumbers}
                  projectId={projectId}
                  meId={meId}
                />
              )}
            </div>
          )}
          {hasMenu ? (
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Message options"
                  className={cn(
                    "shrink-0 text-muted-foreground",
                    "pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100",
                    menuOpen && "pointer-fine:opacity-100",
                  )}
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align={own ? "end" : "start"}>
                {canEdit ? (
                  <DropdownMenuItem className="min-h-11 md:min-h-9" onSelect={onEditStart}>
                    Edit
                  </DropdownMenuItem>
                ) : null}
                {canRemove ? (
                  <DropdownMenuItem
                    className="min-h-11 text-destructive md:min-h-9"
                    onSelect={onRemove}
                  >
                    Remove
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
        {m.editedAt && !removed && !editing ? (
          <span className="px-1 text-[11px] text-muted-foreground">edited</span>
        ) : null}
        {m.status === "sending" ? (
          <span className="px-1 text-[11px] text-muted-foreground">Sending…</span>
        ) : null}
        {m.status === "failed" ? (
          <button
            type="button"
            onClick={onRetry}
            className="flex min-h-11 items-center gap-1 px-1 text-xs font-medium text-destructive md:min-h-7"
          >
            <CircleAlert className="size-3.5" aria-hidden />
            {SEND_FAILED}
          </button>
        ) : null}
      </div>
    </div>
  )
}

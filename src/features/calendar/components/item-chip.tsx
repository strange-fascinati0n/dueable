"use client"

import { useDraggable } from "@dnd-kit/core"
import { AlarmClock, AlertTriangle, CircleCheck, Flag, Lock } from "lucide-react"
import Link from "next/link"
import { AssigneeAvatar, PriorityDot } from "@/features/tasks/components/task-meta"
import { cn } from "@/lib/utils"
import {
  type CalItem,
  deadlineTime,
  deadlineTone,
  isTaskOverdue,
  taskLockNote,
  type Viewer,
} from "../service"

export type ChipVariant = "compact" | "full"

function itemHref(projectId: string, item: CalItem) {
  return item.kind === "task"
    ? `/p/${projectId}/tasks?task=${item.number}`
    : `/p/${projectId}/submissions/${item.id}`
}

export const dragId = (item: CalItem) => `${item.kind}:${item.id}`

/** One calendar item: task "#6 Title" or deliverable "⚑ Title". Status = icon + text, never colour alone. */
export function ChipFace({
  item,
  projectId,
  viewer,
  today,
  now,
  variant,
  dragging,
  overlay,
}: {
  item: CalItem
  projectId: string
  viewer: Viewer
  today: string
  now: Date
  variant: ChipVariant
  dragging?: boolean
  overlay?: boolean
}) {
  const full = variant === "full"
  let tone = "border bg-card"
  let Icon: typeof Flag | null = null
  let status: string | null = null
  if (item.kind === "task") {
    if (item.status === "done") {
      tone = "border border-transparent bg-muted text-muted-foreground"
      Icon = CircleCheck
      status = "Done"
    } else if (isTaskOverdue(item, today)) {
      tone = "border border-danger/30 bg-danger/12 text-danger"
      Icon = AlertTriangle
      status = "Overdue"
    }
  } else {
    const t = deadlineTone(item.dueAt, now)
    Icon = t === "soon" ? AlarmClock : t === "past" ? Lock : Flag
    tone =
      t === "soon"
        ? "border border-warning/30 bg-warning/12 text-warning"
        : t === "past"
          ? "border border-transparent bg-secondary text-secondary-foreground"
          : "border border-primary/25 bg-primary/8 text-primary"
    status = t === "soon" ? "Due soon" : t === "past" ? "Closed" : null
  }
  const lock = item.kind === "task" ? taskLockNote(viewer, item) : null

  const body = (
    <>
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden /> : null}
      {item.kind === "task" ? (
        <span className="tabular shrink-0 opacity-75">#{item.number}</span>
      ) : null}
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          item.kind === "task" && item.status === "done" && "line-through",
        )}
      >
        {item.title}
      </span>
      {status ? <span className="sr-only">, {status}</span> : null}
      {lock ? <span className="sr-only">. {lock}</span> : null}
      {full && item.kind === "deliverable" ? (
        <span className="tabular shrink-0 text-xs opacity-80">{deadlineTime(item.dueAt)}</span>
      ) : null}
    </>
  )

  return (
    <div
      className={cn(
        "relative flex min-w-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium",
        full ? "min-h-9 py-1 pointer-coarse:min-h-11" : "h-6 pointer-coarse:h-7",
        tone,
        dragging && "opacity-50",
        overlay && "rotate-1 shadow-overlay",
      )}
    >
      {overlay ? (
        <div className="flex min-w-0 flex-1 items-center gap-1.5">{body}</div>
      ) : (
        <Link
          href={itemHref(projectId, item)}
          title={item.title}
          className="flex min-w-0 flex-1 items-center gap-1.5 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
        >
          {body}
        </Link>
      )}
      {item.kind === "task" ? (
        <span className="relative z-10 flex shrink-0 items-center gap-1">
          <PriorityDot priority={item.priority} />
          {full ? <AssigneeAvatar name={item.assigneeName} image={item.assigneeImage} /> : null}
        </span>
      ) : null}
    </div>
  )
}

/** A chip that can be dragged to another day (only when the viewer may move it). */
export function DraggableChip(props: React.ComponentProps<typeof ChipFace> & { enabled: boolean }) {
  const { enabled, ...face } = props
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: dragId(props.item),
    data: { day: props.item.day },
    disabled: !enabled,
  })
  return (
    <div
      ref={setNodeRef}
      {...(enabled ? listeners : {})}
      {...(enabled ? attributes : {})}
      aria-roledescription={enabled ? "Draggable item" : undefined}
      className={cn(
        "min-w-0 rounded-md",
        enabled && "cursor-grab touch-manipulation active:cursor-grabbing",
      )}
    >
      <ChipFace {...face} dragging={isDragging} />
    </div>
  )
}

"use client"

import { useDraggable } from "@dnd-kit/core"
import {
  AlarmClock,
  AlertTriangle,
  CircleCheck,
  CircleDashed,
  Flag,
  Lock,
  MapPin,
  Video,
} from "lucide-react"
import Link from "next/link"
import { proposalChipLabel } from "@/features/meetings/proposals"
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

export type ChipVariant = "compact" | "full" | "stacked"

function itemHref(projectId: string, item: CalItem) {
  if (item.kind === "meeting") return `/p/${projectId}/meetings/${item.id}`
  if (item.kind === "proposal") return `/p/${projectId}/meetings/proposals/${item.proposalId}`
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
  } else if (item.kind === "meeting") {
    Icon = item.online ? Video : MapPin
    tone = "border border-dashed border-primary/40 bg-card text-foreground"
    status = "Meeting"
  } else if (item.kind === "proposal") {
    // Not yet a meeting: muted dashed outline, no fill, dashed circle.
    Icon = CircleDashed
    tone = "border border-dashed border-muted-foreground/50 bg-transparent text-muted-foreground"
    status = "proposed"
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

  const stacked = variant === "stacked"
  const title = (
    <span
      className={cn(
        "min-w-0 flex-1",
        variant === "compact" ? "truncate" : "line-clamp-2 break-words",
        item.kind === "task" && item.status === "done" && "line-through",
      )}
    >
      {item.title}
    </span>
  )
  const number =
    item.kind === "task" ? (
      <span className="tabular shrink-0 opacity-75">#{item.number}</span>
    ) : item.kind === "meeting" || item.kind === "proposal" ? (
      <span className="tabular shrink-0 opacity-80">{deadlineTime(item.startsAt)}</span>
    ) : full || stacked ? (
      <span className="tabular shrink-0 opacity-80">{deadlineTime(item.dueAt)}</span>
    ) : null
  const srText = (
    <>
      {status ? <span className="sr-only">, {status}</span> : null}
      {lock ? <span className="sr-only">. {lock}</span> : null}
    </>
  )
  // Week view: title on top (2 lines), "#6"/time + priority + avatar underneath.
  const body = stacked ? (
    <span className="flex min-w-0 flex-1 items-start gap-1.5">
      {Icon ? <Icon className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden /> : null}
      {title}
      {srText}
    </span>
  ) : (
    <>
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden /> : null}
      {item.kind === "task" || item.kind === "meeting" || item.kind === "proposal" ? number : null}
      {title}
      {srText}
      {item.kind === "deliverable" ? number : null}
    </>
  )
  const meta =
    item.kind === "task" ? (
      <span className={cn("relative z-10 flex shrink-0 items-center gap-1", stacked && "w-full")}>
        {stacked ? <span className="mr-auto">{number}</span> : null}
        <PriorityDot priority={item.priority} />
        {full || stacked ? (
          <AssigneeAvatar name={item.assigneeName} image={item.assigneeImage} />
        ) : null}
      </span>
    ) : stacked ? (
      <span className="flex items-center">{number}</span>
    ) : null

  return (
    <div
      className={cn(
        "relative flex min-w-0 rounded-md px-1.5 text-xs font-medium",
        stacked
          ? "flex-col gap-1 py-1.5"
          : full
            ? "min-h-9 items-center gap-1.5 py-1 pointer-coarse:min-h-11"
            : "h-6 items-center gap-1.5 pointer-coarse:h-7",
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
          aria-label={
            item.kind === "proposal" ? proposalChipLabel(item.title, item.startsAt, now) : undefined
          }
          className="flex min-w-0 flex-1 items-center gap-1.5 after:absolute after:inset-0 after:rounded-md focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
        >
          {body}
        </Link>
      )}
      {meta}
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

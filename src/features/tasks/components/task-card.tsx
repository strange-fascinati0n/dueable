"use client"

import { CheckSquare, MessageSquare, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RiskLevelPill } from "@/features/copilot/components/risk-pill"
import { cn } from "@/lib/utils"
import type { TaskCard as TaskCardData } from "../queries"
import { checklistLabel } from "../service"
import { AssigneeAvatar, DueChip, PriorityDot } from "./task-meta"

export function TaskCardFace({
  task,
  today,
  onOpen,
  onMoveMenu,
  dragging,
  className,
}: {
  task: TaskCardData
  today: string
  onOpen: () => void
  onMoveMenu?: () => void
  dragging?: boolean
  className?: string
}) {
  const checklist = checklistLabel(task.checklistDone, task.checklistTotal)
  return (
    <div
      className={cn(
        "group relative flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-card transition-shadow duration-150",
        dragging && "opacity-60 shadow-overlay",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 text-left font-medium after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
        >
          <span className="line-clamp-2 break-words" title={task.title}>
            {task.title}
          </span>
        </button>
        {onMoveMenu ? (
          <Button
            variant="ghost"
            size="icon"
            className="relative z-10 -mt-1 -mr-1 shrink-0"
            aria-label={`More actions for #${task.number}`}
            onClick={onMoveMenu}
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span className="tabular">#{task.number}</span>
        {task.risk ? <RiskLevelPill level={task.risk} className="h-5 px-1.5" /> : null}
        <DueChip dueDate={task.dueDate} status={task.status} today={today} />
        <PriorityDot priority={task.priority} />
        {checklist ? (
          <span className="tabular inline-flex items-center gap-1">
            <CheckSquare className="size-3.5" aria-hidden />
            <span aria-label={`${checklist} subtasks done`}>{checklist}</span>
          </span>
        ) : null}
        {task.commentCount > 0 ? (
          <span className="tabular inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" aria-hidden />
            <span aria-label={`${task.commentCount} comments`}>{task.commentCount}</span>
          </span>
        ) : null}
        <span className="ml-auto">
          <AssigneeAvatar name={task.assigneeName} image={task.assigneeImage} />
        </span>
      </div>
    </div>
  )
}

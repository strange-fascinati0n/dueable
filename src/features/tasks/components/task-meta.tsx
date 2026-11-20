import {
  AlertTriangle,
  Circle,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock,
  Eye,
} from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { UserAvatar } from "@/components/user-avatar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import type { TaskPriority, TaskStatus } from "@/server/db/schema"
import { dueInfo, PRIORITY_LABEL, STATUS_LABEL } from "../service"

const STATUS_UI = {
  todo: { tone: "neutral", icon: Circle },
  in_progress: { tone: "accent", icon: CircleDot },
  for_review: { tone: "warning", icon: Eye },
  done: { tone: "success", icon: CircleCheck },
} as const

export function TaskStatusPill({ status }: { status: TaskStatus }) {
  const s = STATUS_UI[status]
  return (
    <StatusPill tone={s.tone} icon={s.icon}>
      {STATUS_LABEL[status]}
    </StatusPill>
  )
}

const PRIORITY_DOT: Record<TaskPriority, string> = {
  high: "bg-danger",
  medium: "bg-warning",
  low: "bg-muted-foreground",
}

export function PriorityDot({
  priority,
  withLabel,
}: {
  priority: TaskPriority
  withLabel?: boolean
}) {
  const label = `${PRIORITY_LABEL[priority]} priority`
  const dot = (
    <span
      role="img"
      aria-label={label}
      className={cn("inline-block size-2 shrink-0 rounded-full", PRIORITY_DOT[priority])}
    />
  )
  if (withLabel) {
    return (
      <span className="inline-flex items-center gap-1.5">
        {dot}
        <span>{PRIORITY_LABEL[priority]}</span>
      </span>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex size-4 items-center justify-center">{dot}</span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function DueChip({
  dueDate,
  status,
  today,
  className,
}: {
  dueDate: string | null
  status: TaskStatus
  today: string
  className?: string
}) {
  const info = dueInfo(dueDate, status, today)
  if (!info.label) return null
  const Icon = info.kind === "overdue" ? AlertTriangle : Clock
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-xs font-medium whitespace-nowrap",
        info.tone === "danger" && "bg-danger/12 text-danger",
        info.tone === "warning" && "bg-warning/12 text-warning",
        info.tone === "neutral" && "text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {info.label}
    </span>
  )
}

export function AssigneeAvatar({
  name,
  image,
  className,
}: {
  name: string | null
  image: string | null
  className?: string
}) {
  if (!name) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            aria-label="Unassigned"
            className={cn(
              "inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/60 text-muted-foreground",
              className,
            )}
          >
            <CircleDashed className="size-3 opacity-0" aria-hidden />
          </span>
        </TooltipTrigger>
        <TooltipContent>Unassigned</TooltipContent>
      </Tooltip>
    )
  }
  return <UserAvatar name={name} image={image} className={cn("size-6", className)} />
}

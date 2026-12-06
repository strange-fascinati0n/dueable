import { AlertTriangle, Archive, CheckCircle2, Gauge, Minus } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { cn } from "@/lib/utils"
import {
  type Health,
  type HealthLevel,
  NOT_ENOUGH_DATA,
  type ProjectStatus,
  type StatusKind,
} from "../service"

const STATUS_LOOK = {
  at_risk: { tone: "danger", icon: AlertTriangle },
  on_track: { tone: "success", icon: CheckCircle2 },
  archived: { tone: "neutral", icon: Archive },
} as const satisfies Record<StatusKind, unknown>

/** "At risk" / "On track" / "Archived": icon + text. */
export function ProjectStatusPill({ status }: { status: ProjectStatus }) {
  const look = STATUS_LOOK[status.kind]
  return (
    <StatusPill tone={look.tone} icon={look.icon}>
      {status.label}
    </StatusPill>
  )
}

export const HEALTH_LOOK = {
  good: { tone: "success", icon: CheckCircle2, text: "text-success", bar: "bg-success" },
  fair: { tone: "warning", icon: Gauge, text: "text-warning", bar: "bg-warning" },
  attention: { tone: "danger", icon: AlertTriangle, text: "text-danger", bar: "bg-danger" },
} as const satisfies Record<HealthLevel, unknown>

/** "72 · Fair" (or "—" with "Not enough data yet" as the title). */
export function HealthPill({ health, className }: { health: Health | null; className?: string }) {
  if (!health) {
    return (
      <StatusPill tone="neutral" icon={Minus} title={NOT_ENOUGH_DATA} className={className}>
        <span className="sr-only">{NOT_ENOUGH_DATA}</span>
        <span aria-hidden>—</span>
      </StatusPill>
    )
  }
  const look = HEALTH_LOOK[health.level]
  return (
    <StatusPill tone={look.tone} icon={look.icon} className={cn("tabular", className)}>
      {health.score} · {health.label}
    </StatusPill>
  )
}

/** Thin progress bar with its % (or "No tasks yet"). */
export function ProgressLine({ progress }: { progress: number | null }) {
  if (progress === null) return <span className="text-sm text-muted-foreground">No tasks yet</span>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progress"
      >
        <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
      </span>
      <span className="tabular w-10 shrink-0 text-right text-sm font-medium">{progress}%</span>
    </span>
  )
}

/** Small weekly bars (CSS only), at least 120 px wide; numbers in the aria-label. */
export function DoneBars({
  weeks,
  label,
}: {
  weeks: { label: string; done: number }[]
  label: string
}) {
  const max = Math.max(1, ...weeks.map((w) => w.done))
  return (
    <span
      role="img"
      aria-label={label}
      className="flex h-8 w-[136px] shrink-0 items-end gap-1 border-b border-border"
    >
      {weeks.map((w, i) => (
        <span
          key={i}
          title={`${w.label}: ${w.done} done`}
          className="block flex-1 rounded-t-sm bg-chart-1"
          style={{ height: w.done ? `${Math.max(12, (w.done / max) * 100)}%` : "2px" }}
        />
      ))}
    </span>
  )
}

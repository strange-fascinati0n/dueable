import { AlertTriangle, CheckCircle2, Circle, CircleDot, Eye, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { ringLabel, type StatusCounts } from "../dashboard"

type Key = "done" | "overdue" | "for_review" | "in_progress" | "todo"

/** Same colours as the workload bars: primary = in progress, warning = for review. */
const SEGMENTS: { key: Key; label: string; icon: LucideIcon; stroke: string; swatch: string }[] = [
  {
    key: "done",
    label: "Done",
    icon: CheckCircle2,
    stroke: "stroke-chart-2",
    swatch: "bg-chart-2",
  },
  {
    key: "overdue",
    label: "Overdue",
    icon: AlertTriangle,
    stroke: "stroke-chart-4",
    swatch: "bg-chart-4",
  },
  {
    key: "for_review",
    label: "For review",
    icon: Eye,
    stroke: "stroke-chart-3",
    swatch: "bg-chart-3",
  },
  {
    key: "in_progress",
    label: "In progress",
    icon: CircleDot,
    stroke: "stroke-chart-1",
    swatch: "bg-chart-1",
  },
  { key: "todo", label: "To do", icon: Circle, stroke: "stroke-chart-5", swatch: "bg-chart-5" },
]

const R = 48
const C = 2 * Math.PI * R

/** Segmented ring of task statuses with the % complete in the middle and a legend beside it. */
export function StatusRing({ counts }: { counts: StatusCounts }) {
  const shown = SEGMENTS.filter((s) => counts[s.key] > 0)
  const lens = shown.map((s) => (counts[s.key] / counts.total) * C)
  const arcs = shown.map((s, i) => ({
    ...s,
    len: lens[i],
    offset: lens.slice(0, i).reduce((a, b) => a + b, 0),
  }))
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
      <div className="relative size-36 shrink-0" role="img" aria-label={ringLabel(counts)}>
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="14" className="stroke-muted" />
          {arcs.map((a) => (
            <circle
              key={a.key}
              cx="60"
              cy="60"
              r={R}
              fill="none"
              strokeWidth="14"
              className={cn(a.stroke)}
              strokeDasharray={`${a.len} ${C - a.len}`}
              strokeDashoffset={-a.offset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
          <span className="tabular text-display leading-none font-semibold">
            {counts.percent ?? 0}%
          </span>
          <span className="text-xs text-muted-foreground">complete</span>
        </div>
      </div>
      <ul className="flex min-w-0 flex-col gap-1.5 text-sm" aria-hidden>
        {SEGMENTS.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className={cn("size-2.5 shrink-0 rounded-sm", s.swatch)} />
            <s.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="tabular w-8 text-right font-medium">
              {counts[s.key].toLocaleString("en-US")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

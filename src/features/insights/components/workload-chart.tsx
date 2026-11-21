import { Circle, CircleDot, Eye } from "lucide-react"
import { STATUS_LABEL } from "@/features/tasks/service"
import { cn } from "@/lib/utils"
import { segmentWidths, type WorkloadBar } from "../service"

const SEGMENTS = [
  { key: "todo", icon: Circle, bar: "bg-muted-foreground/45" },
  { key: "in_progress", icon: CircleDot, bar: "bg-primary" },
  { key: "for_review", icon: Eye, bar: "bg-warning" },
] as const

/** Horizontal stacked bars of open tasks by status; legend uses icon + text; total at the end. */
export function WorkloadChart({ bars }: { bars: WorkloadBar[] }) {
  const max = Math.max(0, ...bars.map((b) => b.total))
  return (
    <div className="flex flex-col gap-3" data-print="avoid-break">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
        aria-label="Legend"
      >
        {SEGMENTS.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2.5 rounded-sm", s.bar)} aria-hidden />
            <s.icon className="size-3.5" aria-hidden />
            {STATUS_LABEL[s.key]}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2.5">
        {bars.map((b) => {
          const w = segmentWidths(b, max)
          const summary = SEGMENTS.map((s) => `${b[s.key]} ${STATUS_LABEL[s.key]}`).join(", ")
          return (
            <li
              key={b.key}
              className="grid grid-cols-[minmax(0,7rem)_1fr_2rem] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_1fr_2rem]"
            >
              <span
                className={cn(
                  "truncate text-sm",
                  b.key === "unassigned" && "text-muted-foreground",
                )}
                title={b.name}
              >
                {b.name}
              </span>
              <div
                className="flex h-4 overflow-hidden rounded-sm bg-muted"
                role="img"
                aria-label={`${b.name}: ${summary}`}
                title={summary}
              >
                {SEGMENTS.map((s) =>
                  b[s.key] > 0 ? (
                    <div
                      key={s.key}
                      className={cn("h-full border-r border-card last:border-r-0", s.bar)}
                      style={{ width: `${w[s.key]}%` }}
                    />
                  ) : null,
                )}
              </div>
              <span className="tabular text-right text-sm font-medium">{b.total}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

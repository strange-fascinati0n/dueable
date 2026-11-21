"use client"

import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { type GridDay, weekdayShort } from "../service"
import { DraggableChip } from "./item-chip"
import { DayNumber, DropCell, type GridProps } from "./month-grid"

/** Seven columns, every item listed (no "+N more"). */
export function WeekGrid({ days, ...p }: GridProps & { days: GridDay[] }) {
  return (
    <div className="grid grid-cols-7 overflow-hidden rounded-xl border bg-card shadow-card">
      {days.map((d, i) => {
        const items = p.byDay.get(d.day) ?? []
        return (
          <DropCell
            key={d.day}
            day={d.day}
            dragging={p.dragging}
            label={`${weekdayShort(d.day)}, ${formatDate(d.day)}`}
            className={cn("min-h-80 p-1.5", i < 6 && "border-r")}
          >
            <div className="flex items-center gap-1 pb-1 text-xs font-medium text-muted-foreground">
              <DayNumber d={d} prefix={weekdayShort(d.day)} />
            </div>
            {items.map((it) => (
              <DraggableChip
                key={`${it.kind}-${it.id}`}
                item={it}
                projectId={p.projectId}
                viewer={p.viewer}
                today={p.today}
                now={p.now}
                variant="stacked"
                enabled={p.canDrag(it)}
              />
            ))}
          </DropCell>
        )
      })}
    </div>
  )
}

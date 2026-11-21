"use client"

import { useDroppable } from "@dnd-kit/core"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  type CalItem,
  type GridDay,
  moreLabel,
  splitCell,
  type Viewer,
  WEEKDAYS,
  weekdayShort,
} from "../service"
import { ChipFace, DraggableChip } from "./item-chip"

export type GridProps = {
  projectId: string
  viewer: Viewer
  today: string
  now: Date
  byDay: Map<string, CalItem[]>
  canDrag: (item: CalItem) => boolean
  dragging: boolean
}

/** A day cell that accepts drops (highlighted only while an allowed item hovers it). */
export function DropCell({
  day,
  dragging,
  className,
  children,
  label,
}: {
  day: string
  dragging: boolean
  className?: string
  children: React.ReactNode
  label: string
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${day}` })
  return (
    <div
      ref={setNodeRef}
      role="group"
      aria-label={label}
      className={cn(
        "flex min-w-0 flex-col gap-1 transition-colors duration-150",
        dragging && isOver && "bg-primary/12 ring-2 ring-primary ring-inset",
        className,
      )}
    >
      {children}
    </div>
  )
}

export function DayNumber({ d, prefix }: { d: GridDay; prefix?: string }) {
  const n = Number(d.day.slice(8))
  return (
    <span
      className={cn(
        "tabular inline-flex h-6 min-w-6 items-center justify-center self-start rounded-full px-1 text-xs font-medium",
        d.isToday && "bg-primary text-primary-foreground",
        !d.isToday && !d.inMonth && "text-muted-foreground/60",
      )}
      aria-current={d.isToday ? "date" : undefined}
    >
      {prefix ? `${prefix} ${n}` : n}
    </span>
  )
}

export function MonthGrid({ days, ...p }: GridProps & { days: GridDay[] }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-card">
      <div className="grid grid-cols-7 border-b bg-muted/50 text-xs font-medium text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w} className="px-2 py-1.5">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 grid-rows-6">
        {days.map((d, i) => {
          const items = p.byDay.get(d.day) ?? []
          const { shown, more, rest } = splitCell(items)
          return (
            <DropCell
              key={d.day}
              day={d.day}
              dragging={p.dragging}
              label={`${weekdayShort(d.day)}, ${formatDate(d.day)}`}
              className={cn(
                "min-h-28 p-1.5",
                i % 7 !== 6 && "border-r",
                i < 35 && "border-b",
                !d.inMonth && "bg-muted/40",
              )}
            >
              <DayNumber d={d} />
              {shown.map((it) => (
                <DraggableChip
                  key={`${it.kind}-${it.id}`}
                  item={it}
                  projectId={p.projectId}
                  viewer={p.viewer}
                  today={p.today}
                  now={p.now}
                  variant="compact"
                  enabled={p.canDrag(it)}
                />
              ))}
              {more > 0 ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="tabular h-6 justify-start self-start px-1.5 text-xs text-muted-foreground pointer-coarse:h-8"
                    >
                      {moreLabel(more)}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="flex w-72 flex-col gap-1.5 p-2" align="start">
                    <p className="px-1 text-xs font-semibold text-muted-foreground">
                      {weekdayShort(d.day)}, {formatDate(d.day)}
                    </p>
                    {items.map((it) => (
                      <ChipFace
                        key={`${it.kind}-${it.id}`}
                        item={it}
                        projectId={p.projectId}
                        viewer={p.viewer}
                        today={p.today}
                        now={p.now}
                        variant="full"
                      />
                    ))}
                    <span className="sr-only">{rest.length} more</span>
                  </PopoverContent>
                </Popover>
              ) : null}
            </DropCell>
          )
        })}
      </div>
    </div>
  )
}

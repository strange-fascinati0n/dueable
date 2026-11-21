"use client"

import { cn } from "@/lib/utils"
import {
  AGENDA_EMPTY,
  agendaGroups,
  type CalItem,
  type GridDay,
  type Viewer,
  WEEKDAYS,
} from "../service"
import { ChipFace } from "./item-chip"

/** Phone: week strip (tap a day) + 14-day agenda from the selected day. No drag. */
export function Agenda({
  projectId,
  viewer,
  today,
  now,
  days,
  selected,
  items,
  byDay,
  onSelect,
}: {
  projectId: string
  viewer: Viewer
  today: string
  now: Date
  days: GridDay[]
  selected: string
  items: CalItem[]
  byDay: Map<string, CalItem[]>
  onSelect: (day: string) => void
}) {
  const groups = agendaGroups(items, selected, today, now)
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-7 gap-1" role="group" aria-label="Week">
        {days.map((d, i) => {
          const has = (byDay.get(d.day)?.length ?? 0) > 0
          const active = d.day === selected
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onSelect(d.day)}
              aria-pressed={active}
              aria-label={`${WEEKDAYS[i]} ${Number(d.day.slice(8))}${has ? ", has items" : ""}`}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg text-xs",
                active ? "bg-primary/12 font-semibold text-primary" : "text-muted-foreground",
              )}
            >
              <span>{WEEKDAYS[i][0]}</span>
              <span
                className={cn(
                  "tabular inline-flex size-7 items-center justify-center rounded-full text-sm text-foreground",
                  d.isToday && "bg-primary text-primary-foreground",
                )}
              >
                {Number(d.day.slice(8))}
              </span>
              <span
                className={cn("size-1.5 rounded-full", has ? "bg-primary" : "bg-transparent")}
                aria-hidden
              />
            </button>
          )
        })}
      </div>
      {groups.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{AGENDA_EMPTY}</p>
      ) : (
        groups.map((g) => (
          <section key={g.day} className="flex flex-col gap-1.5">
            <h2 className="text-xs font-semibold text-muted-foreground">{g.label}</h2>
            {g.items.map((it) => (
              <ChipFace
                key={`${it.kind}-${it.id}`}
                item={it}
                projectId={projectId}
                viewer={viewer}
                today={today}
                now={now}
                variant="full"
              />
            ))}
          </section>
        ))
      )}
    </div>
  )
}

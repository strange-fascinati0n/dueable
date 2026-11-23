"use client"

import {
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  DragOverlay,
  KeyboardSensor,
  type KeyboardCoordinateGetter,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import {
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  GanttChart,
  List,
} from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useOptimistic, useState, useTransition } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useAction } from "@/components/use-action"
import { updateTask } from "@/features/tasks/actions"
import { addDays } from "@/lib/format"
import { cn } from "@/lib/utils"
import { moveDeliverableDeadline } from "../actions"
import {
  type CalDeliverable,
  type CalItem,
  type CalTask,
  type CalView,
  canDragDeliverable,
  canDragTask,
  DEADLINE_CONFIRM_DESCRIPTION,
  DEADLINE_MOVED,
  deadlineConfirmTitle,
  emptyMonthText,
  type Filters,
  filterItems,
  groupByDay,
  monthGrid,
  monthLabel,
  shiftAnchor,
  taskMovedText,
  type Viewer,
  weekDays,
  weekLabel,
} from "../service"
import { Agenda } from "./agenda"
import { ChipFace, dragId } from "./item-chip"
import { MonthGrid } from "./month-grid"
import { WeekGrid } from "./week-grid"

type Props = {
  projectId: string
  items: CalItem[]
  viewer: Viewer
  readOnly: boolean
  today: string
  nowMs: number
  view: CalView
  date: string
  filters: Filters
  timeline?: React.ReactNode
}

function useParamsNav() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  return (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k)
      else next.set(k, v)
    }
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
}

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }

/** Keyboard: ←/→ move a day, ↑/↓ a week (space lifts and drops). */
const dayKeyboard: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const { droppableRects, active } = context
  const step = STEP[event.code]
  if (!active || !step) return undefined
  event.preventDefault()
  const px = currentCoordinates.x + 4
  const py = currentCoordinates.y + 4
  let current: string | undefined
  for (const [id, r] of droppableRects) {
    if (px >= r.left && px < r.left + r.width && py >= r.top && py < r.top + r.height) {
      current = String(id).slice(4)
    }
  }
  current ??= active.data.current?.day as string | undefined
  if (!current) return undefined
  const target = droppableRects.get(`day:${addDays(current, step)}`)
  if (!target) return currentCoordinates
  return { x: target.left + 4, y: target.top + 28 }
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T
  options: { value: T; label: string; icon?: typeof List }[]
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div
      className={cn("inline-flex rounded-lg bg-muted p-1", className)}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((o) => {
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm whitespace-nowrap pointer-coarse:h-10",
              value === o.value ? "bg-card font-medium shadow-card" : "text-muted-foreground",
            )}
          >
            {Icon ? <Icon className="size-4" aria-hidden /> : null}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function CalendarView({
  projectId,
  items,
  viewer,
  readOnly,
  today,
  nowMs,
  view,
  date,
  filters,
  timeline,
}: Props) {
  const set = useParamsNav()
  const now = useMemo(() => new Date(nowMs), [nowMs])
  const [, startMove] = useTransition()
  const [optimistic, applyMove] = useOptimistic(items, (state, m: { id: string; day: string }) =>
    state.map((it) => (it.kind === "task" && it.id === m.id ? { ...it, day: m.day } : it)),
  )
  const { run } = useAction()
  const [pendingDeadline, setPendingDeadline] = useState<{
    item: CalDeliverable
    day: string
  } | null>(null)
  const [active, setActive] = useState<CalItem | null>(null)

  const visible = useMemo(
    () => filterItems(optimistic, filters, viewer.id),
    [optimistic, filters, viewer.id],
  )
  const byDay = useMemo(() => groupByDay(visible, today), [visible, today])
  const month = useMemo(() => monthGrid(date, today), [date, today])
  const week = useMemo(() => weekDays(date, today), [date, today])

  const canDrag = (it: CalItem) =>
    it.kind === "task"
      ? canDragTask(viewer, it, readOnly)
      : it.kind === "deliverable" && canDragDeliverable(viewer, readOnly)

  function moveTask(t: CalTask, to: string, opts: { undo?: boolean } = {}) {
    if (!canDragTask(viewer, t, readOnly) || t.day === to) return
    const from = t.day
    startMove(async () => {
      applyMove({ id: t.id, day: to })
      const res = await updateTask({ taskId: t.id, dueDate: to })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      if (!opts.undo) {
        toast(taskMovedText(t.number, to, now), {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () => moveTask({ ...t, day: to }, from, { undo: true }),
          },
        })
      }
    })
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: dayKeyboard }),
  )
  const findItem = (id: string | number) => visible.find((it) => dragId(it) === String(id))
  function onDragStart(e: DragStartEvent) {
    setActive(findItem(e.active.id) ?? null)
  }
  function onDragEnd(e: DragEndEvent) {
    const it = findItem(e.active.id)
    setActive(null)
    const over = e.over?.id ? String(e.over.id) : null
    if (!it || !over?.startsWith("day:")) return
    const to = over.slice(4)
    if (to === it.day) return
    if (it.kind === "task") moveTask(it, to)
    else if (it.kind === "deliverable" && canDragDeliverable(viewer, readOnly))
      setPendingDeadline({ item: it, day: to })
  }

  const isTimeline = view === "timeline"
  const monthPrefix = date.slice(0, 7)
  const monthEmpty = view === "month" && !visible.some((it) => it.day.startsWith(monthPrefix))
  const gridProps = {
    projectId,
    viewer,
    today,
    now,
    byDay,
    canDrag,
    dragging: Boolean(active),
  }

  const navButton = (dir: 1 | -1, v: CalView, className: string) => (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={
        dir < 0
          ? v === "month"
            ? "Previous month"
            : "Previous week"
          : v === "month"
            ? "Next month"
            : "Next week"
      }
      onClick={() => set({ date: shiftAnchor(v, date, dir) })}
    >
      {dir < 0 ? (
        <ChevronLeft className="size-5" aria-hidden />
      ) : (
        <ChevronRight className="size-5" aria-hidden />
      )}
    </Button>
  )
  const desktopNavView: CalView = view === "week" ? "week" : "month"

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-display">Calendar</h1>
        <Segmented
          className="hidden md:inline-flex"
          label="View"
          value={view}
          onChange={(v) => set({ view: v === "month" ? null : v })}
          options={[
            { value: "month", label: "Month", icon: CalendarDays },
            { value: "week", label: "Week", icon: CalendarRange },
            { value: "timeline", label: "Timeline", icon: GanttChart },
          ]}
        />
        <Segmented
          className="md:hidden"
          label="View"
          value={isTimeline ? "timeline" : "agenda"}
          onChange={(v) => set({ view: v === "agenda" ? null : "timeline" })}
          options={[
            { value: "agenda", label: "Agenda", icon: List },
            { value: "timeline", label: "Timeline", icon: GanttChart },
          ]}
        />
      </div>

      {isTimeline ? (
        timeline
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 items-center gap-1">
              {navButton(-1, "week", "md:hidden")}
              {navButton(-1, desktopNavView, "hidden md:inline-flex")}
              <span className="tabular min-w-0 truncate px-1 text-lead font-semibold">
                <span className="md:hidden">{weekLabel(date)}</span>
                <span className="hidden md:inline">
                  {view === "week" ? weekLabel(date) : monthLabel(date)}
                </span>
              </span>
              {navButton(1, "week", "md:hidden")}
              {navButton(1, desktopNavView, "hidden md:inline-flex")}
              <Button
                variant="outline"
                size="sm"
                className="ml-1"
                onClick={() => set({ date: null })}
              >
                Today
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label="People"
                value={filters.who}
                onChange={(v) => set({ who: v === "me" ? "me" : null })}
                options={[
                  { value: "everyone", label: "Everyone" },
                  { value: "me", label: "Me" },
                ]}
              />
              <div className="flex items-center gap-2">
                <Switch
                  id="show-done"
                  checked={filters.showDone}
                  onCheckedChange={(c) => set({ done: c ? "1" : null })}
                />
                <Label htmlFor="show-done" className="text-sm font-normal">
                  Show done
                </Label>
              </div>
            </div>
          </div>

          {monthEmpty ? (
            <p className="hidden text-sm text-muted-foreground md:block">{emptyMonthText(date)}</p>
          ) : null}

          <div className="hidden md:block">
            <DndContext
              id="calendar-grid"
              sensors={sensors}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragCancel={() => setActive(null)}
              accessibility={{
                screenReaderInstructions: {
                  draggable:
                    "Press space to lift. Use left and right arrows to move a day, up and down to move a week, then space to drop.",
                },
              }}
            >
              {view === "week" ? (
                <WeekGrid days={week} {...gridProps} />
              ) : (
                <MonthGrid days={month} {...gridProps} />
              )}
              <DragOverlay dropAnimation={null}>
                {active ? (
                  <ChipFace
                    item={active}
                    projectId={projectId}
                    viewer={viewer}
                    today={today}
                    now={now}
                    variant={view === "week" ? "stacked" : "compact"}
                    overlay
                  />
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>

          <div className="md:hidden">
            <Agenda
              projectId={projectId}
              viewer={viewer}
              today={today}
              now={now}
              days={week}
              selected={date}
              items={visible}
              byDay={byDay}
              onSelect={(d) => set({ date: d === today ? null : d })}
            />
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeadline)}
        onOpenChange={(o) => !o && setPendingDeadline(null)}
        title={
          pendingDeadline
            ? deadlineConfirmTitle(
                pendingDeadline.item.title,
                pendingDeadline.item.dueAt,
                pendingDeadline.day,
                now,
              )
            : ""
        }
        description={DEADLINE_CONFIRM_DESCRIPTION}
        confirmLabel="Move deadline"
        onConfirm={() => {
          const p = pendingDeadline
          setPendingDeadline(null)
          if (!p) return
          void run(() => moveDeliverableDeadline({ deliverableId: p.item.id, day: p.day }), {
            success: DEADLINE_MOVED,
          })
        }}
      />
    </div>
  )
}

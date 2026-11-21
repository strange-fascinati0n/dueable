"use client"

import {
  DndContext,
  type DragEndEvent,
  type DragMoveEvent,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { CircleCheck, Circle, Contrast, Diamond, Flag, Plus } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useMemo, useOptimistic, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import { StatusPill, type Tone } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import type { CalDeliverable } from "@/features/calendar/service"
import { addDays, daysBetween, formatShortDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { updateMilestone, updatePhase } from "../actions"
import {
  applyPhaseDrag,
  barGeometry,
  type DragMode,
  milestoneMovedText,
  type MilestoneRow,
  PHASE_STATUS_LABEL,
  phaseMovedText,
  type PhaseRow,
  type PhaseStatus,
  phaseStatus,
  phaseTooltip,
  pxToDays,
  rangeLabel,
  sortMilestones,
  sortPhases,
  TIMELINE_EMPTY,
  TIMELINE_EMPTY_LEADER,
  timelineRange,
  weekTicks,
} from "../service"
import { type Editor, TimelineEditor } from "./timeline-forms"

const DAY_W = 24
const NAME_W = 168

const STATUS_UI: Record<PhaseStatus, { icon: typeof Circle; tone: Tone }> = {
  upcoming: { icon: Circle, tone: "neutral" },
  active: { icon: Contrast, tone: "accent" },
  done: { icon: CircleCheck, tone: "success" },
}

type Props = {
  projectId: string
  phases: PhaseRow[]
  milestones: MilestoneRow[]
  deadlines: CalDeliverable[]
  deliverableOptions: { id: string; title: string }[]
  today: string
  nowMs: number
  canEdit: boolean
  openNew: boolean
}

type Patch =
  | { kind: "phase"; id: string; startDate: string; endDate: string }
  | { kind: "milestone"; id: string; date: string }

export function TimelineView(props: Props) {
  const { projectId, today, canEdit, deliverableOptions } = props
  const now = useMemo(() => new Date(props.nowMs), [props.nowMs])
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const [editor, setEditor] = useState<Editor | null>(() =>
    canEdit && props.openNew ? { kind: "phase", phase: null } : null,
  )
  const [, startMove] = useTransition()
  const [state, apply] = useOptimistic(
    { phases: props.phases, milestones: props.milestones },
    (s, p: Patch) =>
      p.kind === "phase"
        ? {
            ...s,
            phases: s.phases.map((x) =>
              x.id === p.id ? { ...x, startDate: p.startDate, endDate: p.endDate } : x,
            ),
          }
        : {
            ...s,
            milestones: s.milestones.map((x) => (x.id === p.id ? { ...x, date: p.date } : x)),
          },
  )
  const phases = useMemo(() => sortPhases(state.phases), [state.phases])
  const milestones = useMemo(() => sortMilestones(state.milestones), [state.milestones])

  function closeEditor() {
    setEditor(null)
    if (sp.get("new")) {
      const next = new URLSearchParams(sp.toString())
      next.delete("new")
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    }
  }

  function movePhase(p: PhaseRow, to: { startDate: string; endDate: string }, undo = false) {
    if (to.startDate === p.startDate && to.endDate === p.endDate) return
    startMove(async () => {
      apply({ kind: "phase", id: p.id, ...to })
      const res = await updatePhase({ phaseId: p.id, name: p.name, ...to })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      if (!undo)
        toast(phaseMovedText(p.name, to.startDate, to.endDate, now), {
          duration: 5000,
          action: { label: "Undo", onClick: () => movePhase({ ...p, ...to }, p, true) },
        })
    })
  }

  function moveMilestone(m: MilestoneRow, date: string, undo = false) {
    if (date === m.date) return
    startMove(async () => {
      apply({ kind: "milestone", id: m.id, date })
      const res = await updateMilestone({
        milestoneId: m.id,
        name: m.name,
        date,
        deliverableId: m.deliverableId,
      })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      if (!undo)
        toast(milestoneMovedText(m.name, date, now), {
          duration: 5000,
          action: { label: "Undo", onClick: () => moveMilestone({ ...m, date }, m.date, true) },
        })
    })
  }

  const empty = phases.length === 0 && milestones.length === 0
  const addButtons = (
    <>
      <Button onClick={() => setEditor({ kind: "phase", phase: null })}>
        <Plus className="size-4" aria-hidden /> Add phase
      </Button>
      <Button variant="outline" onClick={() => setEditor({ kind: "milestone", milestone: null })}>
        <Plus className="size-4" aria-hidden /> Add milestone
      </Button>
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      {empty ? (
        <EmptyState title={canEdit ? TIMELINE_EMPTY_LEADER : TIMELINE_EMPTY}>
          {canEdit ? addButtons : null}
        </EmptyState>
      ) : (
        <>
          <Chart
            {...props}
            phases={phases}
            milestones={milestones}
            now={now}
            onEdit={setEditor}
            onMovePhase={movePhase}
            onMoveMilestone={moveMilestone}
            addButtons={canEdit ? addButtons : null}
          />
          <PhoneLists
            projectId={projectId}
            phases={phases}
            milestones={milestones}
            today={today}
            now={now}
            canEdit={canEdit}
            onEdit={setEditor}
            addButtons={canEdit ? addButtons : null}
          />
        </>
      )}
      {canEdit ? (
        <TimelineEditor
          editor={editor}
          onClose={closeEditor}
          projectId={projectId}
          today={today}
          deliverables={deliverableOptions}
        />
      ) : null}
    </div>
  )
}

// --- Desktop chart -------------------------------------------------------------------------

type DragState = { id: string; mode: DragMode | "milestone"; days: number } | null

function parseDragId(id: string): { kind: "phase" | "milestone"; id: string; mode: DragMode } {
  const [kind, rid, mode] = id.split(":")
  return {
    kind: kind === "ms" ? "milestone" : "phase",
    id: rid,
    mode: (mode as DragMode) ?? "move",
  }
}

function Chart({
  projectId,
  phases,
  milestones,
  deadlines,
  today,
  now,
  canEdit,
  onEdit,
  onMovePhase,
  onMoveMilestone,
  addButtons,
}: Props & {
  now: Date
  onEdit: (e: Editor) => void
  onMovePhase: (p: PhaseRow, to: { startDate: string; endDate: string }) => void
  onMoveMilestone: (m: MilestoneRow, date: string) => void
  addButtons: React.ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const justDragged = useRef(false)
  const [drag, setDrag] = useState<DragState>(null)
  const range = useMemo(
    () =>
      timelineRange(
        [
          ...phases.flatMap((p) => [p.startDate, p.endDate]),
          ...milestones.map((m) => m.date),
          ...deadlines.map((d) => d.day),
        ],
        today,
      ),
    [phases, milestones, deadlines, today],
  )
  const width = range.days * DAY_W
  const todayX = daysBetween(range.start, today) * DAY_W + DAY_W / 2
  const ticks = weekTicks(range.start, range.end)

  function scrollToToday(smooth: boolean) {
    const el = scroller.current
    if (!el) return
    el.scrollTo({
      left: Math.max(0, todayX + NAME_W - el.clientWidth / 3),
      behavior: smooth ? "smooth" : "auto",
    })
  }
  // Scroll to today once the chart has a width (it is display:none on phones). A callback ref
  // (not an effect) so it also runs when the node is (re)attached.
  const todayLeft = todayX + NAME_W
  const attachScroller = useCallback(
    (el: HTMLDivElement | null) => {
      scroller.current = el
      if (!el) return
      let done = false
      const ro = new ResizeObserver(() => {
        if (done || el.clientWidth === 0) return
        done = true
        el.scrollLeft = Math.max(0, todayLeft - el.clientWidth / 3)
        ro.disconnect()
      })
      ro.observe(el)
      return () => ro.disconnect()
    },
    [todayLeft],
  )

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  )
  function onDragMove(e: DragMoveEvent) {
    const d = parseDragId(String(e.active.id))
    setDrag({
      id: d.id,
      mode: d.kind === "milestone" ? "milestone" : d.mode,
      days: pxToDays(e.delta.x, DAY_W),
    })
  }
  function onDragEnd(e: DragEndEvent) {
    setDrag(null)
    justDragged.current = true
    setTimeout(() => (justDragged.current = false), 0)
    const d = parseDragId(String(e.active.id))
    const days = pxToDays(e.delta.x, DAY_W)
    if (days === 0) return
    if (d.kind === "phase") {
      const p = phases.find((x) => x.id === d.id)
      if (p) onMovePhase(p, applyPhaseDrag(p, d.mode, days))
    } else {
      const m = milestones.find((x) => x.id === d.id)
      if (m) onMoveMilestone(m, addDays(m.date, days))
    }
  }

  const gridBg = {
    backgroundImage: `repeating-linear-gradient(to right, var(--color-border) 0 1px, transparent 1px ${7 * DAY_W}px)`,
  }
  // Each flag label may use the space up to the next flag (icon only when crowded).
  const flagX = (day: string) => daysBetween(range.start, day) * DAY_W + 4
  const visibleDeadlines = deadlines
    .filter((d) => d.day >= range.start && d.day <= range.end)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((d, i, all) => {
      const next = all[i + 1]
      const room = next ? flagX(next.day) - flagX(d.day) - 4 : 144
      return { ...d, x: flagX(d.day), maxW: Math.max(16, Math.min(144, room)) }
    })

  return (
    <div className="hidden flex-col gap-3 md:flex">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lead font-semibold">Timeline</h2>
        <div className="flex flex-wrap items-center gap-2">
          {addButtons}
          <Button variant="outline" size="sm" onClick={() => scrollToToday(true)}>
            Today
          </Button>
        </div>
      </div>
      <DndContext
        id="timeline"
        sensors={sensors}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <div
          ref={attachScroller}
          className="overflow-x-auto rounded-xl border bg-card shadow-card"
          tabIndex={0}
          aria-label="Timeline, scroll sideways"
        >
          <div className="relative" style={{ width: width + NAME_W }}>
            {/* Week labels */}
            <Row label={null} gridBg={gridBg} className="h-8 border-b">
              {ticks.map((t) => (
                <span
                  key={t.day}
                  className="tabular absolute top-1.5 pl-1 text-xs whitespace-nowrap text-muted-foreground"
                  style={{ left: t.offset * DAY_W }}
                >
                  {formatShortDate(t.day, now)}
                </span>
              ))}
            </Row>
            {/* Deadlines lane */}
            <Row
              label={
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Flag className="size-4" aria-hidden /> Deadlines
                </span>
              }
              gridBg={gridBg}
              className="h-10 border-b"
            >
              {visibleDeadlines.map((d) => (
                <Link
                  key={d.id}
                  href={`/p/${projectId}/submissions/${d.id}`}
                  title={`${d.title} · ${formatShortDate(d.day, now)}`}
                  className="absolute top-2 flex h-6 items-center gap-1 overflow-hidden rounded-sm text-xs font-medium text-primary hover:underline"
                  style={{ left: d.x, maxWidth: d.maxW }}
                >
                  <Flag className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{d.title}</span>
                </Link>
              ))}
            </Row>
            {phases.map((p) => {
              const preview =
                drag && drag.id === p.id && drag.mode !== "milestone"
                  ? applyPhaseDrag(p, drag.mode, drag.days)
                  : p
              const status = phaseStatus(p.startDate, p.endDate, today)
              const StatusIcon = STATUS_UI[status].icon
              return (
                <Row
                  key={p.id}
                  gridBg={gridBg}
                  className="h-11 border-b"
                  label={
                    <span className="flex min-w-0 items-center gap-1.5" title={p.name}>
                      <StatusIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="truncate">{p.name}</span>
                      <span className="sr-only">, {PHASE_STATUS_LABEL[status]}</span>
                    </span>
                  }
                >
                  <PhaseBar
                    phase={p}
                    preview={preview}
                    status={status}
                    range={range}
                    today={today}
                    now={now}
                    canEdit={canEdit}
                    onOpen={() => !justDragged.current && onEdit({ kind: "phase", phase: p })}
                  />
                </Row>
              )
            })}
            {milestones.map((m) => {
              const date =
                drag && drag.id === m.id && drag.mode === "milestone"
                  ? addDays(m.date, drag.days)
                  : m.date
              return (
                <Row
                  key={m.id}
                  gridBg={gridBg}
                  className="h-11 border-b last:border-b-0"
                  label={
                    <span className="flex min-w-0 items-center gap-1.5" title={m.name}>
                      <Diamond className="size-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{m.name}</span>
                    </span>
                  }
                >
                  {date >= range.start && date <= range.end ? (
                    <MilestoneMark
                      m={m}
                      x={daysBetween(range.start, date) * DAY_W}
                      date={date}
                      now={now}
                      projectId={projectId}
                      canEdit={canEdit}
                      onOpen={() =>
                        !justDragged.current && onEdit({ kind: "milestone", milestone: m })
                      }
                    />
                  ) : null}
                </Row>
              )
            })}
            {/* Today line */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0.5 -translate-x-1/2 bg-primary"
              style={{ left: NAME_W + todayX }}
              aria-hidden
            />
          </div>
        </div>
      </DndContext>
    </div>
  )
}

function Row({
  label,
  children,
  className,
  gridBg,
}: {
  label: React.ReactNode
  children: React.ReactNode
  className?: string
  gridBg: React.CSSProperties
}) {
  return (
    <div className={cn("flex", className)}>
      <div
        className="sticky left-0 z-30 flex shrink-0 items-center border-r bg-card px-3 text-sm font-medium"
        style={{ width: NAME_W }}
      >
        {label}
      </div>
      <div className="relative flex-1" style={gridBg}>
        {children}
      </div>
    </div>
  )
}

function Handle({ id, side, enabled }: { id: string; side: "start" | "end"; enabled: boolean }) {
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: `phase:${id}:${side}`,
    disabled: !enabled,
  })
  if (!enabled) return null
  return (
    <span
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      tabIndex={-1}
      aria-label={side === "start" ? "Drag to change start date" : "Drag to change end date"}
      className={cn(
        "absolute top-0 bottom-0 z-20 w-3 cursor-ew-resize touch-none pointer-coarse:w-11",
        side === "start"
          ? "-left-1.5 pointer-coarse:-left-5.5"
          : "-right-1.5 pointer-coarse:-right-5.5",
      )}
    >
      <span
        className={cn(
          "absolute top-1/2 h-4 w-1 -translate-y-1/2 rounded-full bg-current opacity-50",
          side === "start" ? "left-1.5 pointer-coarse:left-5" : "right-1.5 pointer-coarse:right-5",
        )}
      />
    </span>
  )
}

function PhaseBar({
  phase,
  preview,
  status,
  range,
  today,
  now,
  canEdit,
  onOpen,
}: {
  phase: PhaseRow
  preview: { startDate: string; endDate: string }
  status: PhaseStatus
  range: { start: string; end: string }
  today: string
  now: Date
  canEdit: boolean
  onOpen: () => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `phase:${phase.id}:move`,
    disabled: !canEdit,
  })
  const geo = barGeometry(preview.startDate, preview.endDate, range.start, range.end)
  if (!geo) return null
  const w = geo.span * DAY_W
  const fits = w >= phase.name.length * 7 + 24
  const tip = phaseTooltip({ ...phase, ...preview }, today, now)
  const style =
    status === "active"
      ? "bg-primary text-primary-foreground"
      : status === "done"
        ? "bg-muted text-muted-foreground border"
        : "border-2 border-primary bg-card text-primary"
  return (
    <div className="absolute top-2 h-7" style={{ left: geo.offset * DAY_W, width: w }}>
      <div
        ref={setNodeRef}
        {...(canEdit ? listeners : {})}
        {...(canEdit ? attributes : { role: "img" })}
        title={tip}
        aria-label={tip}
        onClick={canEdit ? onOpen : undefined}
        onKeyDown={
          canEdit
            ? (e) => {
                if (e.key === "Enter") onOpen()
              }
            : undefined
        }
        className={cn(
          "flex h-full w-full items-center rounded-md px-2 text-xs font-medium whitespace-nowrap",
          style,
          canEdit ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-default",
          isDragging && "shadow-overlay",
          geo.clippedStart && "rounded-l-none",
          geo.clippedEnd && "rounded-r-none",
        )}
      >
        {fits ? <span className="truncate">{phase.name}</span> : null}
      </div>
      {!fits ? (
        <span
          className="pointer-events-none absolute top-1/2 left-full ml-1.5 -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground"
          aria-hidden
        >
          {phase.name}
        </span>
      ) : null}
      <Handle id={phase.id} side="start" enabled={canEdit && !geo.clippedStart} />
      <Handle id={phase.id} side="end" enabled={canEdit && !geo.clippedEnd} />
    </div>
  )
}

function MilestoneMark({
  m,
  x,
  date,
  now,
  projectId,
  canEdit,
  onOpen,
}: {
  m: MilestoneRow
  x: number
  date: string
  now: Date
  projectId: string
  canEdit: boolean
  onOpen: () => void
}) {
  const { attributes, listeners, setNodeRef } = useDraggable({
    id: `ms:${m.id}`,
    disabled: !canEdit,
  })
  const tip = [m.name, formatShortDate(date, now), m.deliverableTitle].filter(Boolean).join(" · ")
  const diamond = (
    <Diamond className="size-5 fill-primary text-primary" strokeWidth={1.5} aria-hidden />
  )
  const label = (
    <span className="text-xs font-medium whitespace-nowrap">
      {m.name}
      <span className="tabular text-muted-foreground"> · {formatShortDate(date, now)}</span>
    </span>
  )
  return (
    <div className="absolute top-1.5 flex h-8 items-center gap-1" style={{ left: x }}>
      {canEdit ? (
        <button
          ref={setNodeRef}
          type="button"
          {...listeners}
          {...attributes}
          title={tip}
          aria-label={tip}
          onClick={onOpen}
          className="inline-flex size-6 cursor-grab touch-none items-center justify-center active:cursor-grabbing pointer-coarse:size-11"
        >
          {diamond}
        </button>
      ) : m.deliverableId && m.deliverableTitle ? (
        <Link
          href={`/p/${projectId}/submissions/${m.deliverableId}`}
          title={tip}
          aria-label={tip}
          className="inline-flex size-6 items-center justify-center"
        >
          {diamond}
        </Link>
      ) : (
        <span title={tip} className="inline-flex size-6 items-center justify-center">
          {diamond}
          <span className="sr-only">{tip}</span>
        </span>
      )}
      {label}
    </div>
  )
}

// --- Phone lists ---------------------------------------------------------------------------

function PhoneLists({
  projectId,
  phases,
  milestones,
  today,
  now,
  canEdit,
  onEdit,
  addButtons,
}: {
  projectId: string
  phases: PhaseRow[]
  milestones: MilestoneRow[]
  today: string
  now: Date
  canEdit: boolean
  onEdit: (e: Editor) => void
  addButtons: React.ReactNode
}) {
  const rowCls = "flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left"
  return (
    <div className="flex flex-col gap-5 md:hidden">
      {addButtons ? <div className="flex flex-wrap gap-2">{addButtons}</div> : null}
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Phases</h2>
        {phases.length === 0 ? (
          <p className="text-sm text-muted-foreground">{TIMELINE_EMPTY}</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card shadow-card">
            {phases.map((p) => {
              const status = phaseStatus(p.startDate, p.endDate, today)
              const ui = STATUS_UI[status]
              const content = (
                <>
                  <ui.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium" title={p.name}>
                      {p.name}
                    </span>
                    <span className="tabular text-xs text-muted-foreground">
                      {rangeLabel(p.startDate, p.endDate, now)}
                    </span>
                  </span>
                  <StatusPill tone={ui.tone} icon={ui.icon}>
                    {PHASE_STATUS_LABEL[status]}
                  </StatusPill>
                </>
              )
              return (
                <li key={p.id}>
                  {canEdit ? (
                    <button
                      type="button"
                      className={rowCls}
                      onClick={() => onEdit({ kind: "phase", phase: p })}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className={rowCls}>{content}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Milestones</h2>
        {milestones.length === 0 ? (
          <p className="text-sm text-muted-foreground">No milestones yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card shadow-card">
            {milestones.map((m) => {
              const content = (
                <>
                  <Diamond className="size-4 shrink-0 fill-primary text-primary" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium" title={m.name}>
                    {m.name}
                  </span>
                  <span className="tabular shrink-0 text-sm text-muted-foreground">
                    {formatShortDate(m.date, now)}
                  </span>
                </>
              )
              return (
                <li key={m.id} className="flex flex-col">
                  {canEdit ? (
                    <button
                      type="button"
                      className={rowCls}
                      onClick={() => onEdit({ kind: "milestone", milestone: m })}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className={rowCls}>{content}</div>
                  )}
                  {m.deliverableId && m.deliverableTitle ? (
                    <Link
                      href={`/p/${projectId}/submissions/${m.deliverableId}`}
                      className="-mt-1 flex min-h-11 items-center gap-1.5 px-3 pb-2 pl-9 text-sm text-primary hover:underline"
                    >
                      <Flag className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{m.deliverableTitle}</span>
                    </Link>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

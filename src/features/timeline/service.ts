// Pure timeline rules: phase status, visible range, bar geometry, drag maths and UI text.
import { mondayOf, monthStart, addMonths } from "@/features/calendar/service"
import { addDays, daysBetween, formatShortDate } from "@/lib/format"

export type PhaseStatus = "upcoming" | "active" | "done"
export const PHASE_STATUS_LABEL: Record<PhaseStatus, string> = {
  upcoming: "Upcoming",
  active: "Active",
  done: "Done",
}

export type PhaseRow = { id: string; name: string; startDate: string; endDate: string }
export type MilestoneRow = {
  id: string
  name: string
  date: string
  deliverableId: string | null
  /** Shown only when the deliverable is active and visible to the viewer. */
  deliverableTitle: string | null
}

/** Upcoming (start > today), Active (start ≤ today ≤ end), Done (end < today). Manila days. */
export function phaseStatus(startDate: string, endDate: string, today: string): PhaseStatus {
  if (startDate > today) return "upcoming"
  if (endDate < today) return "done"
  return "active"
}

export function sortPhases<T extends PhaseRow>(phases: T[]): T[] {
  return [...phases].sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name),
  )
}

export function sortMilestones<T extends MilestoneRow>(ms: T[]): T[] {
  return [...ms].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

/**
 * Visible range: earliest item − 7 days → latest item + 14 days, always covering the current month.
 * Start snapped to a Monday so week labels line up.
 */
export function timelineRange(days: string[], today: string) {
  const mStart = monthStart(today)
  const mEnd = addDays(addMonths(today, 1), -1)
  const sorted = [...days].sort()
  const earliest = sorted.length && sorted[0] < mStart ? sorted[0] : mStart
  const latest =
    sorted.length && sorted[sorted.length - 1] > mEnd ? sorted[sorted.length - 1] : mEnd
  const start = mondayOf(addDays(earliest, -7))
  const end = addDays(latest, 14)
  return { start, end, days: daysBetween(start, end) + 1 }
}

/** Column offset and span (days) of a bar, clamped to the range; null when fully outside. */
export function barGeometry(
  startDate: string,
  endDate: string,
  rangeStart: string,
  rangeEnd: string,
) {
  if (endDate < rangeStart || startDate > rangeEnd) return null
  const s = startDate < rangeStart ? rangeStart : startDate
  const e = endDate > rangeEnd ? rangeEnd : endDate
  return {
    offset: daysBetween(rangeStart, s),
    span: daysBetween(s, e) + 1,
    clippedStart: startDate < rangeStart,
    clippedEnd: endDate > rangeEnd,
  }
}

export type DragMode = "move" | "start" | "end"

/** Move keeps length; edge drags change one end; end is never before start. */
export function applyPhaseDrag(
  p: { startDate: string; endDate: string },
  mode: DragMode,
  deltaDays: number,
): { startDate: string; endDate: string } {
  if (mode === "move")
    return { startDate: addDays(p.startDate, deltaDays), endDate: addDays(p.endDate, deltaDays) }
  if (mode === "start") {
    const s = addDays(p.startDate, deltaDays)
    return { startDate: s > p.endDate ? p.endDate : s, endDate: p.endDate }
  }
  const e = addDays(p.endDate, deltaDays)
  return { startDate: p.startDate, endDate: e < p.startDate ? p.startDate : e }
}

/** Pixel delta → whole days. */
export function pxToDays(px: number, dayWidth: number) {
  return Math.round(px / dayWidth) || 0
}

/** Monday labels inside the range ("Nov 2"). */
export function weekTicks(rangeStart: string, rangeEnd: string) {
  const ticks: { day: string; offset: number }[] = []
  for (let d = mondayOf(rangeStart); d <= rangeEnd; d = addDays(d, 7)) {
    if (d >= rangeStart) ticks.push({ day: d, offset: daysBetween(rangeStart, d) })
  }
  return ticks
}

export function rangeLabel(startDate: string, endDate: string, now: Date) {
  return `${formatShortDate(startDate, now)} – ${formatShortDate(endDate, now)}`
}

export function phaseTooltip(p: PhaseRow, today: string, now: Date) {
  return `${p.name} · ${rangeLabel(p.startDate, p.endDate, now)} · ${PHASE_STATUS_LABEL[phaseStatus(p.startDate, p.endDate, today)]}`
}

export function phaseMovedText(name: string, startDate: string, endDate: string, now: Date) {
  return `Moved ${name} to ${rangeLabel(startDate, endDate, now)}`
}

export function milestoneMovedText(name: string, date: string, now: Date) {
  return `Moved ${name} to ${formatShortDate(date, now)}`
}

export const TIMELINE_EMPTY_LEADER = "Plan your project in phases."
export const TIMELINE_EMPTY = "No phases yet."
export const PHASE_REMOVED = "Phase removed"
export const MILESTONE_REMOVED = "Milestone removed"

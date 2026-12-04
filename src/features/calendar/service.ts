// Pure calendar rules: month/week grids (Mon–Sun, Asia/Manila), item placement, drag rights,
// filters, agenda grouping and the exact UI text.
import { z } from "zod"
import { canEditTask, compareTasks, isOverdue, readOnlyNote } from "@/features/tasks/service"
import { addDays, formatShortDate, manilaDateTime, manilaDay, manilaTime } from "@/lib/format"
import type { MemberRole, TaskPriority, TaskStatus } from "@/server/db/schema"
import { can } from "@/server/permissions"

const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export type CalTask = {
  kind: "task"
  id: string
  number: number
  title: string
  status: TaskStatus
  priority: TaskPriority
  day: string
  assigneeId: string | null
  assigneeName: string | null
  assigneeImage: string | null
  createdById: string
  /** Name shown in "Only … or a Leader can edit this task." (assignee, else creator). */
  ownerName: string | null
}

export type CalDeliverable = {
  kind: "deliverable"
  id: string
  title: string
  dueAt: Date
  day: string
  assignedToMe: boolean
}

/** A meeting (never draggable; cancelled ones aren't loaded). */
export type CalMeeting = {
  kind: "meeting"
  id: string
  title: string
  startsAt: Date
  day: string
  online: boolean
}

/** A future time option of an open meeting proposal (never draggable). `id` = the option id. */
export type CalProposal = {
  kind: "proposal"
  id: string
  proposalId: string
  title: string
  startsAt: Date
  day: string
}

export type CalItem = CalTask | CalDeliverable | CalMeeting | CalProposal

/** Open proposals' future options → calendar items on their Manila start day. */
export function proposalItems(
  rows: { id: string; proposalId: string; title: string; startsAt: Date }[],
): CalProposal[] {
  return rows.map((o) => ({
    kind: "proposal",
    id: o.id,
    proposalId: o.proposalId,
    title: o.title,
    startsAt: o.startsAt,
    day: manilaDay(o.startsAt),
  }))
}

/** Meeting rows → calendar items on their Manila start day. */
export function meetingItems(
  rows: { id: string; title: string; startsAt: Date; meetingUrl: string | null }[],
): CalMeeting[] {
  return rows.map((m) => ({
    kind: "meeting",
    id: m.id,
    title: m.title,
    startsAt: m.startsAt,
    day: manilaDay(m.startsAt),
    online: Boolean(m.meetingUrl),
  }))
}

export type Viewer = { id: string; role: MemberRole }

// --- Days & grids -------------------------------------------------------------------------

function parts(day: string) {
  const [y, m, d] = day.split("-").map(Number)
  return { y, m, d }
}
const pad = (n: number) => String(n).padStart(2, "0")

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(day: string): number {
  const { y, m, d } = parts(day)
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
}

export function mondayOf(day: string): string {
  return addDays(day, -weekdayIndex(day))
}

export function monthStart(day: string): string {
  const { y, m } = parts(day)
  return `${y}-${pad(m)}-01`
}

export function addMonths(day: string, n: number): string {
  const { y, m } = parts(day)
  const idx = y * 12 + (m - 1) + n
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}-01`
}

export type GridDay = { day: string; inMonth: boolean; isToday: boolean }

/** Always 6 weeks, Monday first, for the month containing `anchor`. */
export function monthGrid(anchor: string, today: string): GridDay[] {
  const first = monthStart(anchor)
  const start = mondayOf(first)
  const month = parts(first).m
  return Array.from({ length: 42 }, (_, i) => {
    const day = addDays(start, i)
    return { day, inMonth: parts(day).m === month, isToday: day === today }
  })
}

/** Mon–Sun containing `day`. */
export function weekDays(day: string, today: string): GridDay[] {
  const start = mondayOf(day)
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i)
    return { day: d, inMonth: true, isToday: d === today }
  })
}

/** The Manila calendar day a deadline lands on. */
export function deliverableDay(dueAt: Date): string {
  return manilaDay(dueAt)
}

/** Move a deadline to another Manila day, keeping its Manila time of day. */
export function moveDueAtToDay(dueAt: Date, day: string): Date {
  return manilaDateTime(day, manilaTime(dueAt))
}

// --- Drag rights ---------------------------------------------------------------------------

export function canDragTask(
  viewer: Viewer,
  t: { status: TaskStatus; assigneeId: string | null; createdById: string },
  readOnly: boolean,
): boolean {
  return !readOnly && canEditTask(viewer.role, t, viewer.id)
}

export function canDragDeliverable(viewer: Viewer, readOnly: boolean): boolean {
  return !readOnly && can(viewer.role, "deliverable.edit")
}

/** Why a task chip can't be dragged (same words as the task panel), or null. */
export function taskLockNote(viewer: Viewer, t: CalTask): string | null {
  return readOnlyNote(viewer.role, t, viewer.id, t.ownerName)
}

// --- Filters, sorting, cells ----------------------------------------------------------------

export type Filters = { who: "everyone" | "me"; showDone: boolean }

export function filterItems(items: CalItem[], f: Filters, viewerId: string): CalItem[] {
  return items.filter((it) => {
    if (it.kind === "task") {
      if (!f.showDone && it.status === "done") return false
      if (f.who === "me" && it.assigneeId !== viewerId) return false
      return true
    }
    if (it.kind === "meeting" || it.kind === "proposal") return true
    return f.who === "me" ? it.assignedToMe : true
  })
}

const KIND_ORDER: Record<CalItem["kind"], number> = {
  deliverable: 0,
  meeting: 1,
  proposal: 2,
  task: 3,
}

/** Deliverables first (by time), then meetings, then proposed times (by time), then tasks. */
export function sortDay(items: CalItem[], today: string): CalItem[] {
  const cmp = compareTasks(today)
  return [...items].sort((a, b) => {
    if (a.kind !== b.kind) return KIND_ORDER[a.kind] - KIND_ORDER[b.kind]
    if (a.kind === "deliverable" && b.kind === "deliverable")
      return a.dueAt.getTime() - b.dueAt.getTime()
    if ((a.kind === "meeting" || a.kind === "proposal") && a.kind === b.kind)
      return a.startsAt.getTime() - b.startsAt.getTime()
    const ta = a as CalTask
    const tb = b as CalTask
    return cmp({ ...ta, dueDate: ta.day }, { ...tb, dueDate: tb.day })
  })
}

export function groupByDay(items: CalItem[], today: string): Map<string, CalItem[]> {
  const map = new Map<string, CalItem[]>()
  for (const it of items) {
    const list = map.get(it.day)
    if (list) list.push(it)
    else map.set(it.day, [it])
  }
  for (const [k, v] of map) map.set(k, sortDay(v, today))
  return map
}

export const MAX_PER_CELL = 3

/** Month cell: first 3, then "+N more". */
export function splitCell<T>(items: T[], max = MAX_PER_CELL) {
  if (items.length <= max) return { shown: items, more: 0, rest: [] as T[] }
  return { shown: items.slice(0, max), more: items.length - max, rest: items.slice(max) }
}

export function moreLabel(n: number) {
  return `+${n} more`
}

export function isTaskOverdue(t: CalTask, today: string) {
  return isOverdue(t.day, t.status, today)
}

export type DeadlineTone = "soon" | "past" | "normal"

/** "Due soon" < 48 h; past deadline; else normal. */
export function deadlineTone(dueAt: Date, now: Date): DeadlineTone {
  const ms = dueAt.getTime() - now.getTime()
  if (ms < 0) return "past"
  if (ms < 48 * 3600_000) return "soon"
  return "normal"
}

// --- Agenda (phone) -------------------------------------------------------------------------

export const AGENDA_DAYS = 14

export function weekdayShort(day: string) {
  return WEEKDAYS[weekdayIndex(day)]
}

/** "Mon, Nov 23" (year added when not this Manila year). */
export function dayHeading(day: string, now: Date) {
  return `${weekdayShort(day)}, ${formatShortDate(day, now)}`
}

export type AgendaGroup = { day: string; label: string; items: CalItem[] }

/** 14 days from `from`, empty days skipped; "Today · Sat, Nov 21", "Tomorrow · …", "Mon, Nov 23". */
export function agendaGroups(
  items: CalItem[],
  from: string,
  today: string,
  now: Date,
  days = AGENDA_DAYS,
): AgendaGroup[] {
  const last = addDays(from, days - 1)
  const byDay = groupByDay(
    items.filter((i) => i.day >= from && i.day <= last),
    today,
  )
  return [...byDay.keys()].sort().map((day) => ({
    day,
    label:
      day === today
        ? `Today · ${dayHeading(day, now)}`
        : day === addDays(today, 1)
          ? `Tomorrow · ${dayHeading(day, now)}`
          : dayHeading(day, now),
    items: byDay.get(day)!,
  }))
}

export const AGENDA_EMPTY = "Nothing scheduled in the next 2 weeks."

// --- URL state & navigation -------------------------------------------------------------------

export type CalView = "month" | "week" | "timeline"

const dayRe = /^\d{4}-\d{2}-\d{2}$/
const paramsSchema = z.object({
  view: z.enum(["month", "week", "timeline"]).catch("month"),
  date: z
    .string()
    .regex(dayRe)
    .refine((d) => {
      const { y, m, d: dd } = parts(d)
      const t = new Date(Date.UTC(y, m - 1, dd))
      return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === dd
    })
    .optional()
    .catch(undefined),
  who: z.literal("me").optional().catch(undefined),
  done: z.literal("1").optional().catch(undefined),
})

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v)

export function parseCalendarParams(
  sp: Record<string, string | string[] | undefined>,
  today: string,
) {
  const p = paramsSchema.parse({
    view: one(sp.view),
    date: one(sp.date),
    who: one(sp.who),
    done: one(sp.done),
  })
  return {
    view: p.view as CalView,
    date: p.date ?? today,
    filters: { who: p.who ? "me" : "everyone", showDone: p.done === "1" } as Filters,
  }
}

/** ‹ › : months in Month view, weeks otherwise. */
export function shiftAnchor(view: CalView, date: string, dir: 1 | -1): string {
  return view === "month" ? addMonths(date, dir) : addDays(mondayOf(date), 7 * dir)
}

/** "Nov 2026". */
export function monthLabel(day: string) {
  const { y, m } = parts(day)
  return `${MONTHS[m - 1]} ${y}`
}

/** "Nov 16 – 22" / "Nov 30 – Dec 6" / "Dec 28, 2026 – Jan 3, 2027". */
export function weekLabel(day: string) {
  const start = mondayOf(day)
  const end = addDays(start, 6)
  const a = parts(start)
  const b = parts(end)
  if (a.y !== b.y) return `${MONTHS[a.m - 1]} ${a.d}, ${a.y} – ${MONTHS[b.m - 1]} ${b.d}, ${b.y}`
  if (a.m !== b.m) return `${MONTHS[a.m - 1]} ${a.d} – ${MONTHS[b.m - 1]} ${b.d}`
  return `${MONTHS[a.m - 1]} ${a.d} – ${b.d}`
}

export function emptyMonthText(day: string) {
  return `Nothing scheduled in ${MONTHS_LONG[parts(day).m - 1]}.`
}

/** Inclusive day range to load so month grid, week view and phone agenda all have data. */
export function loadRange(date: string) {
  const grid = monthGrid(date, date)
  const from = [grid[0].day, mondayOf(date)].sort()[0]
  const to = [grid[41].day, addDays(mondayOf(date), 6), addDays(date, AGENDA_DAYS - 1)].sort()[2]
  return { from, to }
}

// --- Text -------------------------------------------------------------------------------------

export function taskMovedText(number: number, day: string, now: Date) {
  return `Moved #${number} to ${formatShortDate(day, now)}`
}

function time12(date: Date) {
  const [hh, mm] = manilaTime(date).split(":").map(Number)
  const h = hh % 12 === 0 ? 12 : hh % 12
  return `${h}:${pad(mm)} ${hh < 12 ? "AM" : "PM"}`
}

export function deadlineTime(dueAt: Date) {
  return time12(dueAt)
}

export function deadlineConfirmTitle(title: string, dueAt: Date, day: string, now: Date) {
  return `Move “${title}” to ${formatShortDate(day, now)}, ${time12(dueAt)}?`
}

export const DEADLINE_CONFIRM_DESCRIPTION = "Late and overdue flags update for everyone."
export const DEADLINE_MOVED = "Deadline moved"

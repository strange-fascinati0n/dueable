// Pure contribution rules for Insights. Numbers are computed from tasks, submissions and comments,
// never stored. Task due dates are Manila calendar days; ranges start at Manila midnight.
import { addDays, manilaDay, manilaMidnight, manilaToday } from "@/lib/format"
import type { SubmissionStatus, TaskStatus } from "@/server/db/schema"
import { isOverdue } from "@/features/tasks/service"
import { isLate } from "@/features/submissions/service"

export const RANGES = ["7d", "30d", "all"] as const
export type Range = (typeof RANGES)[number]
export const RANGE_LABEL: Record<Range, string> = {
  "7d": "7 days",
  "30d": "30 days",
  all: "All time",
}
/** Longer label for the print header. */
export const RANGE_PRINT_LABEL: Record<Range, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
}

export function parseRange(v: unknown): Range {
  return typeof v === "string" && (RANGES as readonly string[]).includes(v) ? (v as Range) : "all"
}

/** Start of the range (inclusive): Manila midnight of today−6 / today−29; null = all time. */
export function rangeStart(range: Range, now: Date): Date | null {
  if (range === "all") return null
  const today = manilaToday(now)
  return manilaMidnight(addDays(today, range === "7d" ? -6 : -29))
}

export type InsightTask = {
  assigneeId: string | null
  status: TaskStatus
  dueDate: string | null
  completedAt: Date | null
  /** Needed only for "open at range end" (Reports); Insights ignores it. */
  createdAt?: Date
}
export type InsightDeliverable = { id: string; dueAt: Date; assignees: string[] }
export type InsightSubmission = {
  deliverableId: string
  submitterId: string
  /** First version's time (on-time rule); null when no version exists. */
  firstAt: Date | null
  status: SubmissionStatus
}
export type InsightComment = { authorId: string; createdAt: Date }

export type InsightData = {
  tasks: InsightTask[]
  deliverables: InsightDeliverable[]
  submissions: InsightSubmission[]
  comments: InsightComment[]
}

export type OpenByStatus = { todo: number; in_progress: number; for_review: number }

export type Contribution = {
  /** Tasks ever assigned (any status, any time): drives "No tasks yet." */
  assigned: number
  done: number
  /** Done tasks that had a due date / of those, finished on or before the Manila due day. */
  withDue: number
  onTime: number
  open: number
  overdue: number
  byStatus: OpenByStatus
  subs: { onTime: number; late: number; missing: number; approved: number; counted: number }
  comments: number
  /** Meetings attended / held while a Leader or Member (filled by the query; "—" when absent). */
  meetings?: { attended: number; held: number }
}

/** In [from, to): either bound may be null (open). */
const inRange = (d: Date, from: Date | null, to: Date | null = null) =>
  (!from || d.getTime() >= from.getTime()) && (!to || d.getTime() < to.getTime())

/** Was a task finished on time? Completed on or before its Manila due day. */
export function finishedOnTime(dueDate: string, completedAt: Date): boolean {
  return manilaDay(completedAt) <= dueDate
}

/**
 * Open at a past moment `end`: created by then and not completed by then. Tasks have no status
 * history, so a done task reopened later (completedAt cleared) counts as open.
 */
export function openAt(t: InsightTask, end: Date): boolean {
  if (t.createdAt && t.createdAt.getTime() >= end.getTime()) return false
  if (t.status !== "done") return true
  return Boolean(t.completedAt && t.completedAt.getTime() >= end.getTime())
}

export type ContributionOpts = {
  from: Date | null
  now: Date
  today?: string
  /** Exclusive end of the range (Reports); null/omitted = up to now (Insights). */
  to?: Date | null
  /**
   * Open/Overdue "at range end" instead of now (Reports, ranges that ended before today):
   * `end` = Manila midnight after the last day, `endDay` = that next Manila day.
   */
  atEnd?: { end: Date; endDay: string } | null
}

/**
 * One person's numbers. Done/on time follow `completedAt` in range; Open/Overdue are "now" (or at
 * range end when `atEnd` is given); submissions count deliverables past deadline or already
 * submitted (first version decides late); comments follow `createdAt`.
 */
export function contribution(
  userId: string,
  data: InsightData,
  opts: ContributionOpts,
): Contribution {
  const { from, now } = opts
  const to = opts.to ?? null
  const atEnd = opts.atEnd ?? null
  const today = opts.today ?? manilaToday(now)
  const c: Contribution = {
    assigned: 0,
    done: 0,
    withDue: 0,
    onTime: 0,
    open: 0,
    overdue: 0,
    byStatus: { todo: 0, in_progress: 0, for_review: 0 },
    subs: { onTime: 0, late: 0, missing: 0, approved: 0, counted: 0 },
    comments: 0,
  }
  for (const t of data.tasks) {
    if (t.assigneeId !== userId) continue
    c.assigned++
    if (atEnd) {
      if (openAt(t, atEnd.end)) {
        c.open++
        if (t.status !== "done") c.byStatus[t.status]++
        if (isOverdue(t.dueDate, "todo", atEnd.endDay)) c.overdue++
      }
      if (t.status === "done" && t.completedAt && inRange(t.completedAt, from, to)) {
        c.done++
        if (t.dueDate) {
          c.withDue++
          if (finishedOnTime(t.dueDate, t.completedAt)) c.onTime++
        }
      }
      continue
    }
    if (t.status === "done") {
      if ((from || to) && (!t.completedAt || !inRange(t.completedAt, from, to))) continue
      c.done++
      if (t.dueDate && t.completedAt) {
        c.withDue++
        if (finishedOnTime(t.dueDate, t.completedAt)) c.onTime++
      }
    } else {
      c.open++
      c.byStatus[t.status]++
      if (isOverdue(t.dueDate, t.status, today)) c.overdue++
    }
  }
  for (const d of data.deliverables) {
    const sub = data.submissions.find((s) => s.deliverableId === d.id && s.submitterId === userId)
    if (sub?.firstAt) {
      if (!inRange(sub.firstAt, from, to)) continue
      c.subs.counted++
      if (isLate(sub.firstAt, d.dueAt)) c.subs.late++
      else c.subs.onTime++
      if (sub.status === "approved") c.subs.approved++
    } else if (d.assignees.includes(userId) && d.dueAt.getTime() < now.getTime()) {
      if (!inRange(d.dueAt, from, to)) continue
      c.subs.counted++
      c.subs.missing++
    }
  }
  for (const cm of data.comments) {
    if (cm.authorId === userId && inRange(cm.createdAt, from, to)) c.comments++
  }
  return c
}

/** Anything worth showing for a former member? */
export function hasWork(c: Contribution): boolean {
  return c.assigned > 0 || c.subs.counted > 0 || c.comments > 0
}

export function isEmptyProject(taskCount: number, deliverableCount: number) {
  return taskCount === 0 && deliverableCount === 0
}

// --- Text ------------------------------------------------------------------------------

export const NO_TASKS = "No tasks yet."
export const EMPTY_PROJECT = "Insights appear once tasks and deliverables are assigned."
export const YOUR_CONTRIBUTION = "Your contribution"
export const FORMER_MEMBERS = "Former members"

export function onTimeText(c: Contribution) {
  return c.withDue ? `${c.onTime}/${c.withDue}` : "—"
}
export function onTimeTitle(c: Contribution) {
  return c.withDue
    ? `${c.onTime} of ${c.withDue} ${c.withDue === 1 ? "task" : "tasks"} with a due date finished on time`
    : "No finished tasks with a due date"
}
export function subsText(c: Contribution) {
  return c.subs.counted ? `${c.subs.onTime}/${c.subs.counted}` : "—"
}
export function subsTitle(c: Contribution) {
  const s = c.subs
  return s.counted
    ? `${s.onTime} on time, ${s.late} late, ${s.missing} missing · ${s.approved} approved`
    : "No deliverables due yet"
}

// --- Sorting ---------------------------------------------------------------------------

export const SORT_KEYS = [
  "name",
  "done",
  "onTime",
  "open",
  "overdue",
  "subs",
  "meetings",
  "comments",
] as const
export type SortKey = (typeof SORT_KEYS)[number]
export type SortDir = "asc" | "desc"

function sortValue(c: Contribution, key: Exclude<SortKey, "name">): number | null {
  switch (key) {
    case "done":
      return c.done
    case "onTime":
      return c.withDue ? c.onTime / c.withDue : null
    case "open":
      return c.open
    case "overdue":
      return c.overdue
    case "subs":
      return c.subs.counted ? c.subs.onTime / c.subs.counted : null
    case "meetings":
      return c.meetings?.held ? c.meetings.attended / c.meetings.held : null
    case "comments":
      return c.comments
  }
}

/** Table order; "—" values always last; ties by name. */
export function sortRows<T extends { name: string; c: Contribution }>(
  rows: T[],
  key: SortKey,
  dir: SortDir,
): T[] {
  const sign = dir === "asc" ? 1 : -1
  const byName = (a: T, b: T) => a.name.localeCompare(b.name)
  return [...rows].sort((a, b) => {
    if (key === "name") return sign * byName(a, b)
    const av = sortValue(a.c, key)
    const bv = sortValue(b.c, key)
    if (av === null && bv === null) return byName(a, b)
    if (av === null) return 1
    if (bv === null) return -1
    return av === bv ? byName(a, b) : sign * (av - bv)
  })
}

/** Numbers first click sorts high→low; names A→Z. */
export function defaultDir(key: SortKey): SortDir {
  return key === "name" ? "asc" : "desc"
}

// --- Workload --------------------------------------------------------------------------

export type WorkloadBar = { key: string; name: string; total: number } & OpenByStatus
export const UNASSIGNED = "Unassigned"

/** Open tasks per person by status, plus an "Unassigned" row when asked and non-empty. */
export function workloadBars(
  people: { id: string; name: string }[],
  tasks: Pick<InsightTask, "assigneeId" | "status">[],
  opts: { unassigned: boolean },
): WorkloadBar[] {
  const bar = (key: string, name: string, match: (a: string | null) => boolean): WorkloadBar => {
    const b: WorkloadBar = { key, name, todo: 0, in_progress: 0, for_review: 0, total: 0 }
    for (const t of tasks) {
      if (t.status === "done" || !match(t.assigneeId)) continue
      b[t.status]++
      b.total++
    }
    return b
  }
  const bars = people.map((p) => bar(p.id, p.name, (a) => a === p.id))
  if (opts.unassigned) {
    const u = bar("unassigned", UNASSIGNED, (a) => a === null)
    if (u.total > 0) bars.push(u)
  }
  return bars
}

/** Segment widths (%) against the busiest bar, so bars compare across people. */
export function segmentWidths(b: WorkloadBar, max: number) {
  const pct = (n: number) => (max > 0 ? (n / max) * 100 : 0)
  return { todo: pct(b.todo), in_progress: pct(b.in_progress), for_review: pct(b.for_review) }
}

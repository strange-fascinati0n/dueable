// Pure rules for the Home dashboard: stat cards and their week-over-week chips, the weekly chart's
// buckets, the status ring, the workload top 5, the attention split and "Coming up". Plain arrays +
// `now` in, plain numbers and strings out; the page decides who may see what before calling these.
import { finishedOnTime, openAt } from "@/features/insights/service"
import { isOverdue } from "@/features/tasks/service"
import type { PersonStatus } from "@/features/submissions/service"
import {
  addDays,
  daysBetween,
  formatShortDate,
  formatTime,
  manilaDay,
  manilaMidnight,
  manilaWeekRange,
} from "@/lib/format"
import { type SortDir, sortBy } from "@/lib/sort"
import type { TaskStatus } from "@/server/db/schema"
import type { AttentionItem, UpcomingGroup } from "./service"

const DAY_MS = 86_400_000
export const MAX_WEEKS = 8
export const ATTENTION_SHOWN = 5
export const WORKLOAD_SHOWN = 5

export type DashTask = {
  status: TaskStatus
  dueDate: string | null
  assigneeId: string | null
  completedAt?: Date | null
  createdAt?: Date
  archivedAt?: Date | null
}

/** Not archived; Members (no `seeAll`) keep only their own tasks. */
export function scopeTasks<T extends DashTask>(
  tasks: T[],
  viewer: { id: string; seeAll: boolean },
): T[] {
  return tasks.filter((t) => !t.archivedAt && (viewer.seeAll || t.assigneeId === viewer.id))
}

const fmt = (n: number) => n.toLocaleString("en-US")

// --- Chips --------------------------------------------------------------------------------

export type ChipIcon = "up" | "down" | "same" | "info" | "alert"
export type ChipTone = "success" | "danger" | "muted"
export type Chip = { icon: ChipIcon; tone: ChipTone; text: string; aria: string }
export type Stat = { value: string; period: string; chip: Chip }

export const NO_BASELINE: Chip = {
  icon: "info",
  tone: "muted",
  text: "No data last week",
  aria: "No data last week",
}

/** Change vs last week. `points`: percentage points ("12 pts"). Up is good or bad per card. */
export function deltaChip(delta: number, opts: { upIsGood: boolean; points?: boolean }): Chip {
  if (!Number.isFinite(delta)) return NO_BASELINE
  if (delta === 0) {
    return { icon: "same", tone: "muted", text: "Same as last week", aria: "Same as last week" }
  }
  const n = Math.abs(delta)
  const unit = opts.points ? " pts" : ""
  const spoken = opts.points ? ` ${n === 1 ? "point" : "points"}` : ""
  const up = delta > 0
  return {
    icon: up ? "up" : "down",
    tone: up === opts.upIsGood ? "success" : "danger",
    text: `${fmt(n)}${unit} vs last week`,
    aria: `${up ? "Up" : "Down"} ${fmt(n)}${spoken} from last week`,
  }
}

/** Any task that already existed 7 days ago (otherwise there is nothing to compare with). */
function hadTasks(tasks: DashTask[], then: Date) {
  return tasks.some((t) => !t.createdAt || t.createdAt.getTime() < then.getTime())
}

const asInsight = (t: DashTask) => ({
  assigneeId: t.assigneeId,
  status: t.status,
  dueDate: t.dueDate,
  completedAt: t.completedAt ?? null,
  createdAt: t.createdAt,
})

/** Open tasks now vs open at the same moment 7 days ago (`openAt`); up = bad. */
export function openStat(tasks: DashTask[], now: Date): Stat {
  const value = tasks.filter((t) => t.status !== "done").length
  const then = new Date(now.getTime() - 7 * DAY_MS)
  const chip = hadTasks(tasks, then)
    ? deltaChip(value - tasks.filter((t) => openAt(asInsight(t), then)).length, {
        upIsGood: false,
      })
    : NO_BASELINE
  return { value: fmt(value), period: "Now", chip }
}

/** Overdue now vs overdue 7 days ago (open then and due before that Manila day); up = bad. */
export function overdueStat(tasks: DashTask[], now: Date): Stat {
  const today = manilaDay(now)
  const value = tasks.filter((t) => isOverdue(t.dueDate, t.status, today)).length
  const then = new Date(now.getTime() - 7 * DAY_MS)
  const thenDay = manilaDay(then)
  const before = tasks.filter(
    (t) => openAt(asInsight(t), then) && t.dueDate !== null && t.dueDate < thenDay,
  ).length
  const chip = hadTasks(tasks, then) ? deltaChip(value - before, { upIsGood: false }) : NO_BASELINE
  return { value: fmt(value), period: "Now", chip }
}

function onTimeShare(tasks: DashTask[], from: Date, to: Date) {
  const finished = tasks.filter(
    (t) =>
      t.status === "done" &&
      t.completedAt &&
      t.dueDate &&
      t.completedAt.getTime() >= from.getTime() &&
      t.completedAt.getTime() < to.getTime(),
  )
  if (finished.length === 0) return null
  const ok = finished.filter((t) => finishedOnTime(t.dueDate!, t.completedAt!)).length
  return Math.round((ok / finished.length) * 100)
}

/** On-time % of tasks finished this week (with a due date) vs last full week, in points; up = good. */
export function onTimeStat(tasks: DashTask[], now: Date): Stat {
  const week = manilaWeekRange(now)
  const lastStart = manilaMidnight(addDays(week.startDay, -7))
  const current = onTimeShare(tasks, week.start, new Date(now.getTime() + 1))
  const last = onTimeShare(tasks, lastStart, week.start)
  if (current === null) {
    return {
      value: "—",
      period: "No finished tasks yet",
      chip:
        last === null
          ? NO_BASELINE
          : {
              icon: "info",
              tone: "muted",
              text: `Last week: ${last}%`,
              aria: `Last week: ${last}% on time`,
            },
    }
  }
  return {
    value: `${current}%`,
    period: "This week",
    chip: last === null ? NO_BASELINE : deltaChip(current - last, { upIsGood: true, points: true }),
  }
}

/** Submissions waiting for review; chip = how many arrived (latest version) since Monday. */
export function reviewStat(reviews: { submittedAt: Date }[], now: Date): Stat {
  const start = manilaWeekRange(now).start.getTime()
  const fresh = reviews.filter((r) => r.submittedAt.getTime() >= start).length
  const text = fresh ? `${fmt(fresh)} new this week` : "None new this week"
  return {
    value: fmt(reviews.length),
    period: "Now",
    chip: { icon: "info", tone: "muted", text, aria: text },
  }
}

/** Member: own deliverables due in the next 7 Manila days still to submit or revise. */
export function myDeliverablesStat(mine: { dueAt: Date; status: PersonStatus }[], now: Date): Stat {
  const today = manilaDay(now)
  const last = addDays(today, 6)
  const value = mine.filter((d) => {
    const day = manilaDay(d.dueAt)
    return (
      day >= today && day <= last && (d.status === "not_submitted" || d.status === "needs_revision")
    )
  }).length
  const overdue = mine.filter((d) => d.status === "overdue").length
  const chip: Chip = overdue
    ? {
        icon: "alert",
        tone: "danger",
        text: `${fmt(overdue)} overdue`,
        aria: `${fmt(overdue)} overdue`,
      }
    : { icon: "same", tone: "muted", text: "None overdue", aria: "None overdue" }
  return { value: fmt(value), period: "Next 7 days", chip }
}

// --- Weekly chart -------------------------------------------------------------------------

export type Week = { startDay: string; start: Date; end: Date; label: string }

/**
 * Manila weeks (Mon–Sun) up to and including this week: at most 8, never before the week of
 * `firstAt` (the project's start), always at least this week.
 */
export function weekBuckets(now: Date, firstAt: Date, max = MAX_WEEKS): Week[] {
  const thisWeek = manilaWeekRange(now).startDay
  const firstWeek = manilaWeekRange(firstAt).startDay
  const span = firstWeek < thisWeek ? Math.round(daysBetween(firstWeek, thisWeek) / 7) + 1 : 1
  const n = Math.max(1, Math.min(max, span))
  return Array.from({ length: n }, (_, i) => {
    const startDay = addDays(thisWeek, -7 * (n - 1 - i))
    return {
      startDay,
      start: manilaMidnight(startDay),
      end: manilaMidnight(addDays(startDay, 7)),
      label: i === n - 1 ? "This week" : formatShortDate(startDay, now),
    }
  })
}

/** The dashboard's first week: the earlier of the project's creation and its oldest task. */
export function firstActivity(projectCreatedAt: Date, tasks: DashTask[]): Date {
  let first = projectCreatedAt.getTime()
  for (const t of tasks)
    if (t.createdAt && t.createdAt.getTime() < first) first = t.createdAt.getTime()
  return new Date(first)
}

export type WeekPoint = { label: string; startDay: string; due: number; done: number }
export type Series = { points: WeekPoint[]; empty: boolean }

const inWeek = (d: Date, w: Week) =>
  d.getTime() >= w.start.getTime() && d.getTime() < w.end.getTime()

function series(points: WeekPoint[]): Series {
  return { points, empty: points.every((p) => p.due === 0 && p.done === 0) }
}

/** Tasks: Due = due date (calendar day) in the week; Completed = completed in the week (Manila). */
export function taskSeries(tasks: DashTask[], weeks: Week[]): Series {
  return series(
    weeks.map((w) => {
      const endDay = addDays(w.startDay, 6)
      return {
        label: w.label,
        startDay: w.startDay,
        due: tasks.filter((t) => t.dueDate && t.dueDate >= w.startDay && t.dueDate <= endDay)
          .length,
        done: tasks.filter((t) => t.status === "done" && t.completedAt && inWeek(t.completedAt, w))
          .length,
      }
    }),
  )
}

/**
 * Submissions: Due = deliverable × assignee pairs due in the week; Received = first versions sent
 * in the week. Members (no `seeAll`) count only their own pairs and submissions.
 */
export function submissionSeries(
  deliverables: { id: string; dueAt: Date; assignees: string[] }[],
  submissions: { deliverableId: string; submitterId: string; firstAt: Date | null }[],
  weeks: Week[],
  viewer: { id: string; seeAll: boolean },
): Series {
  return series(
    weeks.map((w) => ({
      label: w.label,
      startDay: w.startDay,
      due: deliverables
        .filter((d) => inWeek(d.dueAt, w))
        .reduce(
          (n, d) =>
            n + (viewer.seeAll ? d.assignees.length : d.assignees.includes(viewer.id) ? 1 : 0),
          0,
        ),
      done: submissions.filter(
        (s) => s.firstAt && inWeek(s.firstAt, w) && (viewer.seeAll || s.submitterId === viewer.id),
      ).length,
    })),
  )
}

/** Gridline scale: integer steps (1, 2, 5 × 10ⁿ), at most 4 steps, top ≥ 2. */
export function niceScale(max: number): { top: number; ticks: number[] } {
  const target = Math.max(2, Math.ceil(max))
  let step = 1
  for (let mag = 1; ; mag *= 10) {
    const s = [1, 2, 5].map((k) => k * mag).find((k) => k * 4 >= target)
    if (s) {
      step = s
      break
    }
  }
  const top = step * Math.ceil(target / step)
  const ticks: number[] = []
  for (let v = 0; v <= top; v += step) ticks.push(v)
  return { top, ticks }
}

/** Screen-reader summary of a chart. */
export function chartSummary(s: Series, kind: "tasks" | "submissions"): string {
  const [dueWord, doneWord] =
    kind === "tasks" ? ["tasks due", "completed"] : ["submissions due", "received"]
  const due = s.points.reduce((n, p) => n + p.due, 0)
  const done = s.points.reduce((n, p) => n + p.done, 0)
  const last = s.points[s.points.length - 1]
  const span = s.points.length === 1 ? "This week" : `Last ${s.points.length} weeks`
  const total = `${span}: ${fmt(due)} ${dueWord}, ${fmt(done)} ${doneWord}`
  return s.points.length === 1
    ? total
    : `${total}; this week ${fmt(last.due)} due, ${fmt(last.done)} ${doneWord}`
}

// --- Status ring --------------------------------------------------------------------------

export type StatusCounts = {
  done: number
  overdue: number
  for_review: number
  in_progress: number
  todo: number
  total: number
  /** progressPercent(done, total); null when there are no tasks. */
  percent: number | null
}

/** Mutually exclusive: open tasks past due count as Overdue only. */
export function statusCounts(tasks: DashTask[], today: string): StatusCounts {
  const c: StatusCounts = {
    done: 0,
    overdue: 0,
    for_review: 0,
    in_progress: 0,
    todo: 0,
    total: 0,
    percent: null,
  }
  for (const t of tasks) {
    if (t.archivedAt) continue
    c.total++
    if (t.status === "done") c.done++
    else if (isOverdue(t.dueDate, t.status, today)) c.overdue++
    else c[t.status]++
  }
  c.percent = c.total ? Math.round((c.done / c.total) * 100) : null
  return c
}

export function ringLabel(c: StatusCounts): string {
  return `${c.percent ?? 0}% complete: ${c.done} done, ${c.overdue} overdue, ${c.for_review} for review, ${c.in_progress} in progress, ${c.todo} to do`
}

// --- Workload -----------------------------------------------------------------------------

/** Busiest 5 people by open tasks (ties by name); "Unassigned" stays last. */
export function topWorkload<B extends { key: string; name: string; total: number }>(
  bars: B[],
  limit = WORKLOAD_SHOWN,
): B[] {
  const people = bars
    .filter((b) => b.key !== "unassigned")
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, limit)
  const u = bars.find((b) => b.key === "unassigned")
  return u ? [...people, u] : people
}

/** "83%" or "—" (no finished tasks with a due date). */
export function onTimePercent(c: { onTime: number; withDue: number }): string {
  return c.withDue ? `${Math.round((c.onTime / c.withDue) * 100)}%` : "—"
}

// --- Attention ----------------------------------------------------------------------------

/** Top 5 + the rest for "See all"; the Rate item leaves the list for the banner. */
export function splitAttention(items: AttentionItem[], limit = ATTENTION_SHOWN) {
  const rate = items.find((i) => i.kind === "rate") ?? null
  const list = items.filter((i) => i.kind !== "rate")
  return { shown: list.slice(0, limit), rest: list.slice(limit), total: list.length, rate }
}

// --- Coming up ----------------------------------------------------------------------------

export type ComingEntry =
  | { kind: "task"; key: string; number: number; title: string }
  | { kind: "deliverable"; key: string; id: string; title: string }
  | { kind: "meeting"; key: string; id: string; title: string; time: string; now: boolean }
export type ComingGroup = { day: string; label: string; entries: ComingEntry[] }

/** Next 7 Manila days of due dates (from `upcoming`), plus the next meeting if it falls in them. */
export function comingUp(input: {
  groups: UpcomingGroup[]
  meeting: { id: string; title: string; startsAt: Date; endsAt: Date } | null
  today: string
  now: Date
}): ComingGroup[] {
  const { today, now } = input
  const last = addDays(today, 6)
  const out: ComingGroup[] = input.groups
    .filter((g) => g.day <= last)
    .map((g) => ({
      day: g.day,
      label: g.label,
      entries: g.entries.map((e): ComingEntry =>
        e.kind === "task"
          ? { kind: "task", key: `t-${e.id}`, number: e.number, title: e.title }
          : { kind: "deliverable", key: `d-${e.id}`, id: e.id, title: e.title },
      ),
    }))
  const m = input.meeting
  if (m) {
    const happening = m.startsAt <= now
    const day = happening ? today : manilaDay(m.startsAt)
    if (day <= last) {
      const entry: ComingEntry = {
        kind: "meeting",
        key: `m-${m.id}`,
        id: m.id,
        title: m.title,
        time: happening ? "Happening now" : formatTime(m.startsAt),
        now: happening,
      }
      const g = out.find((x) => x.day === day)
      if (g) g.entries.unshift(entry)
      else {
        out.push({
          day,
          label:
            day === today
              ? "Today"
              : day === addDays(today, 1)
                ? "Tomorrow"
                : formatShortDate(day, now),
          entries: [entry],
        })
        out.sort((a, b) => a.day.localeCompare(b.day))
      }
    }
  }
  return out
}

// --- Member table (Leaders/Advisers: Home › Table) ----------------------------------------

export type TableKey = "name" | "open" | "dueWeek" | "overdue" | "doneWeek" | "onTime" | "high"

export type MemberTableRow = {
  userId: string
  name: string
  open: number
  dueWeek: number
  overdue: number
  doneWeek: number
  /** On-time % of tasks finished in the last 30 days; null = none finished ("—"). */
  onTime: number | null
  high: number
}

/**
 * One row per active Leader/Member (never Advisers): open tasks, open due this Manila week,
 * overdue, done this week, on time (30 days, from Insights) and High early warnings assigned.
 */
export function memberTable(input: {
  people: { userId: string; name: string; role: "leader" | "member" | "adviser" }[]
  tasks: DashTask[]
  risks: { level: "high" | "medium"; assigneeId: string | null }[]
  onTime: Map<string, { onTime: number; withDue: number }>
  now: Date
}): MemberTableRow[] {
  const today = manilaDay(input.now)
  const week = manilaWeekRange(input.now)
  const tasks = input.tasks.filter((t) => !t.archivedAt)
  return input.people
    .filter((p) => p.role !== "adviser")
    .map((p) => {
      const mine = tasks.filter((t) => t.assigneeId === p.userId)
      const open = mine.filter((t) => t.status !== "done")
      const c = input.onTime.get(p.userId)
      return {
        userId: p.userId,
        name: p.name,
        open: open.length,
        dueWeek: open.filter(
          (t) => t.dueDate && t.dueDate >= week.startDay && t.dueDate <= week.endDay,
        ).length,
        overdue: open.filter((t) => isOverdue(t.dueDate, t.status, today)).length,
        doneWeek: mine.filter(
          (t) =>
            t.status === "done" &&
            t.completedAt &&
            t.completedAt.getTime() >= week.start.getTime() &&
            t.completedAt.getTime() <= input.now.getTime(),
        ).length,
        onTime: c && c.withDue ? Math.round((c.onTime / c.withDue) * 100) : null,
        high: input.risks.filter((r) => r.level === "high" && r.assigneeId === p.userId).length,
      }
    })
}

/** Name A→Z by default; numbers sort high→low first; "—" (no on-time data) always last. */
export function sortMemberTable(
  rows: MemberTableRow[],
  key: TableKey,
  dir: SortDir,
): MemberTableRow[] {
  const byName = (a: MemberTableRow, b: MemberTableRow) =>
    a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  return sortBy(rows, (r) => (key === "name" ? r.name : r[key]), dir, byName)
}

/** First click on a column: names A→Z, numbers biggest first. */
export function defaultDir(key: TableKey): SortDir {
  return key === "name" ? "asc" : "desc"
}

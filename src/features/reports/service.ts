// Pure rules for Reports: ranges, titles, templates, summary math and which text/controls show.
// Numbers are computed live from tasks, submissions, phases, milestones and closed peer rounds.
import { addMonths, monthStart } from "@/features/calendar/service"
import {
  type Contribution,
  contribution,
  finishedOnTime,
  type InsightData,
  type InsightTask,
  onTimeText,
  openAt,
  subsText,
} from "@/features/insights/service"
import { type Rate, rateText } from "@/features/meetings/service"
import { progressPercent } from "@/features/projects/service"
import { isLate, PERSON_STATUS_LABEL, type PersonStatus } from "@/features/submissions/service"
import { isOverdue } from "@/features/tasks/service"
import { type PhaseStatus, phaseStatus } from "@/features/timeline/service"
import {
  addDays,
  daysBetween,
  formatDate,
  formatDateTime,
  formatShortDate,
  manilaDay,
  manilaMidnight,
  manilaParts,
  manilaToday,
  manilaWeekRange,
} from "@/lib/format"
import type { MemberRole, ReportTemplate, ReviewDecision } from "@/server/db/schema"

export type { ReportTemplate }
export const TEMPLATES = ["adviser", "funder"] as const satisfies readonly ReportTemplate[]
export const TEMPLATE_LABEL: Record<ReportTemplate, string> = {
  adviser: "Adviser report",
  funder: "Funder report",
}
export const TEMPLATE_CHOICE: Record<ReportTemplate, { label: string; hint: string }> = {
  adviser: { label: "Adviser", hint: "everything, including per-member" },
  funder: { label: "Funder", hint: "totals only, no individual numbers" },
}

// --- Text ------------------------------------------------------------------------------

export const NO_SAVED_LEADER = "No saved reports yet."
export const NO_SAVED_ADVISER = "No saved reports yet. Run a quick report below."
export const EMPTY_PROJECT = "Reports need tasks or deliverables first."
export const NO_ACTIVITY = "Nothing was due or completed in this period."
export const NO_DELIVERABLES = "No deliverable deadlines in this period."
export const NO_PEER = "No peer evaluation closed in this period"
export const NO_NOTES = "No notes"
export const TITLE_REQUIRED = "Give the report a title."
export const TITLE_TOO_LONG = "Keep the title under 100 characters."
export const END_BEFORE_START = "The end date can't be before the start date."
export const RANGE_TOO_LONG = "Pick a range of one year or less."
export const NOTE_TOO_LONG = "Keep each note under 2,000 characters."
export const BAD_DATE = "Pick a start and end date."
export const SAVED = "Report saved"
export const ARCHIVED = "Report archived"
export const MAX_NOTE = 2000
export const MAX_TITLE = 100
export const MAX_DAYS = 366

export const NOTE_FIELDS = [
  { key: "highlights", label: "Highlights" },
  { key: "problems", label: "Problems" },
  { key: "nextSteps", label: "Next steps" },
] as const
export type NoteKey = (typeof NOTE_FIELDS)[number]["key"]
export type Notes = Record<NoteKey, string | null>

// --- Ranges ----------------------------------------------------------------------------

export type DayRange = { from: string; to: string }
export const QUICK_PICKS = ["this_week", "last_week", "this_month", "last_month"] as const
export type QuickPick = (typeof QUICK_PICKS)[number]
export const QUICK_LABEL: Record<QuickPick, string> = {
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
}

/** Manila days; weeks are Mon–Sun, months are calendar months. */
export function quickRange(pick: QuickPick, now: Date): DayRange {
  const today = manilaToday(now)
  const week = manilaWeekRange(now)
  switch (pick) {
    case "this_week":
      return { from: week.startDay, to: week.endDay }
    case "last_week":
      return { from: addDays(week.startDay, -7), to: addDays(week.startDay, -1) }
    case "this_month":
      return { from: monthStart(today), to: addDays(addMonths(today, 1), -1) }
    case "last_month":
      return { from: addMonths(today, -1), to: addDays(monthStart(today), -1) }
  }
}

/** Which quick pick (if any) a range equals today. */
export function matchQuickPick(r: DayRange, now: Date): QuickPick | null {
  return (
    QUICK_PICKS.find((p) => {
      const q = quickRange(p, now)
      return q.from === r.from && q.to === r.to
    }) ?? null
  )
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
export function isIsoDay(v: unknown): v is string {
  if (typeof v !== "string" || !ISO_DAY.test(v)) return false
  const [y, m, d] = v.split("-").map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Error text for a range, or null when fine (end ≥ start, at most 366 days inclusive). */
export function checkRange(from: string, to: string): string | null {
  if (!isIsoDay(from) || !isIsoDay(to)) return BAD_DATE
  if (to < from) return END_BEFORE_START
  if (daysBetween(from, to) + 1 > MAX_DAYS) return RANGE_TOO_LONG
  return null
}

/** Unsaved view params; anything invalid falls back to "This month", Adviser. */
export function parseViewParams(
  sp: Record<string, string | string[] | undefined>,
  now: Date,
): DayRange & { template: ReportTemplate } {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const from = one(sp.from)
  const to = one(sp.to)
  const t = one(sp.template)
  const template: ReportTemplate = t === "funder" ? "funder" : "adviser"
  if (from && to && checkRange(from, to) === null) return { from, to, template }
  return { ...quickRange("this_month", now), template }
}

export function viewHref(projectId: string, r: DayRange, template: ReportTemplate) {
  return `/p/${projectId}/reports/view?from=${r.from}&to=${r.to}&template=${template}`
}

const MONTH_LONG = [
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

const yearOf = (day: string) => Number(day.slice(0, 4))
const shortNoYear = (day: string) => formatShortDate(day, manilaMidnight(day))

/** "Oct 1 – Oct 31, 2026"; across years "Dec 29, 2025 – Jan 4, 2026". */
export function rangeText(r: DayRange): string {
  if (yearOf(r.from) !== yearOf(r.to)) return `${formatDate(r.from)} – ${formatDate(r.to)}`
  return `${shortNoYear(r.from)} – ${formatDate(r.to)}`
}

/** Is the range exactly one calendar month? */
function wholeMonth(r: DayRange) {
  return r.from === monthStart(r.from) && r.to === addDays(addMonths(r.from, 1), -1)
}

/**
 * "October progress report" (a whole month this Manila year; other years add the year),
 * else "Progress report, Nov 16 – 22" / "Oct 28 – Nov 3" / "Dec 29, 2025 – Jan 4, 2026".
 */
export function defaultTitle(r: DayRange, now: Date): string {
  const thisYear = manilaParts(now).year
  if (wholeMonth(r)) {
    const m = MONTH_LONG[Number(r.from.slice(5, 7)) - 1]
    return yearOf(r.from) === thisYear
      ? `${m} progress report`
      : `${m} ${yearOf(r.from)} progress report`
  }
  let span: string
  if (yearOf(r.from) !== yearOf(r.to)) span = `${formatDate(r.from)} – ${formatDate(r.to)}`
  else {
    const end =
      r.from.slice(0, 7) === r.to.slice(0, 7) ? String(Number(r.to.slice(8))) : shortNoYear(r.to)
    span = `${shortNoYear(r.from)} – ${end}`
    if (yearOf(r.from) !== thisYear) span += `, ${yearOf(r.from)}`
  }
  return `Progress report, ${span}`
}

/** UTC bounds: from = Manila midnight of the first day; to = Manila midnight after the last day. */
export function rangeBounds(r: DayRange) {
  return { from: manilaMidnight(r.from), to: manilaMidnight(addDays(r.to, 1)) }
}

/** "1 meeting held in this period" / "3 meetings held in this period". */
export function meetingsHeldText(n: number) {
  return `${n} meeting${n === 1 ? "" : "s"} held in this period`
}

/** Range ended before today → numbers "at range end"; otherwise live "now" numbers. */
export function endedBeforeToday(r: DayRange, now: Date) {
  return r.to < manilaToday(now)
}

// --- Summary ---------------------------------------------------------------------------

export type SummaryPhase = { name: string; startDate: string; endDate: string; status: PhaseStatus }
export type SummaryMilestone = { name: string; date: string; hit: boolean }

export type Summary = {
  doneInRange: number
  dueInRange: number
  dueOnTime: number
  /** Overall completion now: done ÷ non-archived tasks; null when no tasks. */
  completion: number | null
  doneNow: number
  totalNow: number
  overdueAtEnd: number
  phases: SummaryPhase[]
  milestones: SummaryMilestone[]
  nextMilestones: SummaryMilestone[]
  /** Meetings held in the period (not cancelled, ended by the period end or now). */
  meetingsHeld?: number
}

const dayIn = (day: string, r: DayRange) => day >= r.from && day <= r.to

/** Summary numbers. `tasks` are the project's non-archived tasks. */
export function summarize(
  input: {
    tasks: InsightTask[]
    phases: { name: string; startDate: string; endDate: string }[]
    milestones: { name: string; date: string }[]
  },
  r: DayRange,
  now: Date,
): Summary {
  const today = manilaToday(now)
  const { to: end } = rangeBounds(r)
  const ended = endedBeforeToday(r, now)
  let doneInRange = 0
  let dueInRange = 0
  let dueOnTime = 0
  let overdueAtEnd = 0
  let doneNow = 0
  for (const t of input.tasks) {
    if (t.status === "done") doneNow++
    if (t.status === "done" && t.completedAt && dayIn(manilaDay(t.completedAt), r)) doneInRange++
    if (t.dueDate && dayIn(t.dueDate, r)) {
      dueInRange++
      if (t.status === "done" && t.completedAt && finishedOnTime(t.dueDate, t.completedAt))
        dueOnTime++
    }
    if (ended) {
      if (openAt(t, end) && isOverdue(t.dueDate, "todo", addDays(r.to, 1))) overdueAtEnd++
    } else if (isOverdue(t.dueDate, t.status, today)) overdueAtEnd++
  }
  const ms = [...input.milestones].sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
  )
  const toMs = (m: { name: string; date: string }) => ({ ...m, hit: m.date <= today })
  return {
    doneInRange,
    dueInRange,
    dueOnTime,
    completion: progressPercent(doneNow, input.tasks.length),
    doneNow,
    totalNow: input.tasks.length,
    overdueAtEnd,
    phases: input.phases
      .filter((p) => p.startDate <= r.to && p.endDate >= r.from)
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.name.localeCompare(b.name))
      .map((p) => ({ ...p, status: phaseStatus(p.startDate, p.endDate, today) })),
    milestones: ms.filter((m) => dayIn(m.date, r)).map(toMs),
    nextMilestones: ms
      .filter((m) => m.date > r.to)
      .slice(0, 3)
      .map(toMs),
  }
}

/** "Nothing was due or completed in this period." */
export function noActivity(s: Summary, deliverableCount: number) {
  return s.doneInRange === 0 && s.dueInRange === 0 && deliverableCount === 0
}

// --- Deliverables ----------------------------------------------------------------------

export type DeliverablePersonInput = {
  userId: string
  name: string
  former: boolean
  status: PersonStatus
  /** First version's time (decides late, like Insights); null when nothing submitted. */
  firstAt: Date | null
  review: { decision: ReviewDecision; at: Date } | null
}
export type DeliverableInput = {
  id: string
  title: string
  dueAt: Date
  people: DeliverablePersonInput[]
}

export type DeliverableCounts = {
  onTime: number
  late: number
  missing: number
  approved: number
  needsRevision: number
  notDueYet: number
}

export type DeliverablePersonRow = {
  userId: string
  name: string
  former: boolean
  status: PersonStatus
  statusText: string
  late: boolean
  submittedAt: Date | null
  reviewText: string | null
}

export type ReportDeliverable = {
  id: string
  title: string
  dueAt: Date
  counts: DeliverableCounts
  /** Adviser template only; Funder reports never carry names. */
  rows: DeliverablePersonRow[]
}

export function deliverableCounts(d: DeliverableInput, now: Date): DeliverableCounts {
  const c: DeliverableCounts = {
    onTime: 0,
    late: 0,
    missing: 0,
    approved: 0,
    needsRevision: 0,
    notDueYet: 0,
  }
  for (const p of d.people) {
    if (p.firstAt) {
      if (isLate(p.firstAt, d.dueAt)) c.late++
      else c.onTime++
    } else if (d.dueAt.getTime() < now.getTime()) c.missing++
    else c.notDueYet++
    if (p.status === "approved") c.approved++
    if (p.status === "needs_revision") c.needsRevision++
  }
  return c
}

/** "On time 3 · Late 1 · Missing 0 · Approved 2 · Needs revision 1" (+ "· Not due yet 2" when > 0). */
export function countsText(c: DeliverableCounts): string {
  const parts = [
    `On time ${c.onTime}`,
    `Late ${c.late}`,
    `Missing ${c.missing}`,
    `Approved ${c.approved}`,
    `Needs revision ${c.needsRevision}`,
  ]
  if (c.notDueYet > 0) parts.push(`Not due yet ${c.notDueYet}`)
  return parts.join(" · ")
}

const DECISION_LABEL: Record<ReviewDecision, string> = {
  approved: "Approved",
  needs_revision: "Needs revision",
}

export function reportDeliverables(
  ds: DeliverableInput[],
  template: ReportTemplate,
  now: Date,
): ReportDeliverable[] {
  return [...ds]
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime() || a.title.localeCompare(b.title))
    .map((d) => ({
      id: d.id,
      title: d.title,
      dueAt: d.dueAt,
      counts: deliverableCounts(d, now),
      rows:
        template === "adviser"
          ? [...d.people]
              .sort((a, b) => Number(a.former) - Number(b.former) || a.name.localeCompare(b.name))
              .map((p) => ({
                userId: p.userId,
                name: p.name,
                former: p.former,
                status: p.status,
                statusText: PERSON_STATUS_LABEL[p.status],
                late: Boolean(p.firstAt && isLate(p.firstAt, d.dueAt)),
                submittedAt: p.firstAt,
                reviewText: p.review
                  ? `${DECISION_LABEL[p.review.decision]} ${formatShortDate(p.review.at, now)}`
                  : null,
              }))
          : [],
    }))
}

// --- Members ---------------------------------------------------------------------------

export type ReportPerson = { userId: string; name: string; role: MemberRole; active: boolean }

export type MemberRow = {
  userId: string
  name: string
  former: boolean
  done: number
  onTime: string
  open: number
  overdue: number
  subs: string
  /** "4.3", or null when no peer round closed in the range rated them. */
  peer: string | null
  /** Meetings attended / held while a Leader or Member: "5/6" or "—". */
  meetings: string
}

/** Did this person do anything in the range? (former/deleted members are listed only then) */
export function hasWorkInRange(c: Contribution): boolean {
  return c.done > 0 || c.open > 0 || c.subs.counted > 0 || c.comments > 0
}

/** One-decimal average, or null with no scores. */
export function peerAverage(scores: number[]): string | null {
  if (!scores.length) return null
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length
  return (Math.round(avg * 10) / 10).toFixed(1)
}

/**
 * Per-member contribution for the range (Adviser only; Funder gets []). Active Leaders/Members
 * always; former/deleted members when they had work in range. Peer = scores from rounds closed in
 * the range (no raters, no comments).
 */
export function memberRows(
  people: ReportPerson[],
  data: InsightData,
  peerScores: { rateeId: string; score: number }[],
  r: DayRange,
  template: ReportTemplate,
  now: Date,
  meetingRates: ReadonlyMap<string, Rate> = new Map(),
): MemberRow[] {
  if (template !== "adviser") return []
  const { from, to } = rangeBounds(r)
  const atEnd = endedBeforeToday(r, now) ? { end: to, endDay: addDays(r.to, 1) } : null
  const rows = people
    .filter((p) => p.role !== "adviser" || !p.active)
    .map((p) => ({ p, c: contribution(p.userId, data, { from, to, now, atEnd }) }))
    .filter(({ p, c }) => p.active || hasWorkInRange(c))
    .map(({ p, c }) => ({
      userId: p.userId,
      name: p.name,
      former: !p.active,
      done: c.done,
      onTime: onTimeText(c),
      open: c.open,
      overdue: c.overdue,
      subs: subsText(c),
      peer: peerAverage(peerScores.filter((s) => s.rateeId === p.userId).map((s) => s.score)),
      meetings: rateText(meetingRates.get(p.userId)),
    }))
  return rows.sort((a, b) => Number(a.former) - Number(b.former) || a.name.localeCompare(b.name))
}

// --- Assembled report ------------------------------------------------------------------

export type ReportData = {
  projectName: string
  title: string
  range: DayRange
  template: ReportTemplate
  preparedBy: string
  asOf: Date
  summary: Summary
  noActivity: boolean
  deliverables: ReportDeliverable[]
  members: MemberRow[]
  notes: Notes
  /** Narrative summary (saved reports and the form preview). */
  summaryText?: string | null
  /** "Summary drafted with AI and reviewed by …": the reviewer's name, or null. */
  summaryAiBy?: string | null
  /** Saved reports: whether a Leader reviewed the summary yet (one-click reports start unreviewed). */
  summaryState?: ReviewState
  summaryAiAssisted?: boolean
}

/** "Figures as of Nov 22, 2026, 3:40 PM" (Manila). */
export function figuresAsOf(now: Date) {
  return `Figures as of ${formatDateTime(now)}`
}

export function printedLine(now: Date) {
  return `Printed ${formatDate(now)} · Dueable`
}

// --- Which controls show ---------------------------------------------------------------

export type ReportControls = {
  print: boolean
  edit: boolean
  archive: boolean
  saveAs: boolean
  /** Leaders see "No notes" for empty sections on screen; others don't see empty sections. */
  showEmptyNotes: boolean
}

export function reportControls(
  role: MemberRole,
  archived: boolean,
  saved: boolean,
): ReportControls {
  const manage = role === "leader" && !archived
  return {
    print: role !== "member",
    edit: manage && saved,
    archive: manage && saved,
    saveAs: manage && !saved,
    showEmptyNotes: manage,
  }
}

/** List page: header button, empty text and quick picks per role / project state. */
export function listView(input: {
  role: MemberRole
  archived: boolean
  emptyProject: boolean
  savedCount: number
}) {
  const { role, archived, emptyProject, savedCount } = input
  const leader = role === "leader"
  return {
    newButton: leader && !archived && !emptyProject,
    quick: !emptyProject,
    emptyText: emptyProject
      ? EMPTY_PROJECT
      : savedCount === 0
        ? leader && !archived
          ? NO_SAVED_LEADER
          : NO_SAVED_ADVISER
        : null,
  }
}

/** Trim a note; blank → null. */
export function cleanNote(v: string | null | undefined): string | null {
  const t = v?.trim()
  return t ? t : null
}

// --- One-click progress report -----------------------------------------------------------

/** This week so far (Monday → today, Manila); on a Monday, last full week (Mon–Sun). */
export function generatedRange(now: Date): DayRange {
  const today = manilaToday(now)
  const week = manilaWeekRange(now)
  if (today === week.startDay) {
    return { from: addDays(week.startDay, -7), to: addDays(week.startDay, -1) }
  }
  return { from: week.startDay, to: today }
}

/** "Progress report · Dec 1–6, 2026"; "Nov 30 – Dec 5, 2026"; "Dec 29, 2025 – Jan 4, 2026". */
export function generatedTitle(r: DayRange): string {
  let span: string
  if (yearOf(r.from) !== yearOf(r.to)) span = `${formatDate(r.from)} – ${formatDate(r.to)}`
  else if (r.from.slice(0, 7) === r.to.slice(0, 7)) {
    span = `${shortNoYear(r.from)}–${Number(r.to.slice(8))}, ${yearOf(r.to)}`
  } else span = `${shortNoYear(r.from)} – ${formatDate(r.to)}`
  return `Progress report · ${span}`
}

export const REPORT_EXISTS = "This week's report already exists."

export type ReviewState = "none" | "reviewed" | "ai_unreviewed" | "basic_unreviewed"

/**
 * A summary counts as reviewed once a Leader saved it or tapped "Mark as reviewed" (both set
 * summary_by_id). A generated summary has no reviewer yet.
 */
export function reviewState(r: {
  summary: string | null
  summaryAiAssisted: boolean
  summaryById: string | null
}): ReviewState {
  if (!r.summary?.trim()) return "none"
  if (r.summaryById) return "reviewed"
  return r.summaryAiAssisted ? "ai_unreviewed" : "basic_unreviewed"
}

/** Print/view line under the summary. */
export function summaryNote(state: ReviewState): string | null {
  if (state === "ai_unreviewed") return "Summary drafted with AI, not reviewed yet"
  if (state === "basic_unreviewed")
    return "Basic summary from the report's numbers, not reviewed yet"
  return null
}

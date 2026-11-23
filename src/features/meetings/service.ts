// Pure rules for Meetings: times, check-in window, attendance statuses and rates, text, and
// action item → task mapping. No database or network here.
import { validateLink } from "@/features/tasks/service"
import {
  addDays,
  formatShortDate,
  formatTime,
  formatWeekday,
  manilaDateTime,
  manilaDay,
  manilaParts,
  manilaTime,
} from "@/lib/format"
import type { AttendanceStatus, MemberRole } from "@/server/db/schema"

export type { AttendanceStatus }

export const MAX_TITLE = 100
export const MAX_LOCATION = 200
export const MAX_AGENDA = 4000
export const MAX_MINUTES = 10000
export const MAX_ITEM = 120
export const MAX_HOURS = 8
const MIN = 60_000
const HOUR = 60 * MIN
/** Check-in opens 15 minutes before the start and closes at the end. */
export const CHECK_IN_OPENS_MS = 15 * MIN
/** Checked in by start + 10 min = Present; later = Late. */
export const LATE_AFTER_MS = 10 * MIN
export const PAST_PAGE = 10

export const TITLE_REQUIRED = "Give the meeting a title."
export const TITLE_TOO_LONG = `Keep the title under ${MAX_TITLE} characters.`
export const DATE_REQUIRED = "Pick a date."
export const TIME_REQUIRED = "Pick a start and end time."
export const END_BEFORE_START = "End time must be after the start time."
export const TOO_LONG = "Meetings can be up to 8 hours."
export const LINK_ERROR = "Enter a link that starts with https://"
export const LOCATION_TOO_LONG = `Keep the location under ${MAX_LOCATION} characters.`
export const AGENDA_TOO_LONG = "Keep the agenda under 4,000 characters."
export const MINUTES_TOO_LONG = "Keep the minutes under 10,000 characters."
export const ITEM_REQUIRED = "Write the action item."
export const ITEM_TOO_LONG = `Keep the action item under ${MAX_ITEM} characters.`
export const PICK_ACTIVE_MEMBER = "Pick an active member."
export const ALREADY_A_TASK = "That action item is already a task."
export const NOT_FOUND = "That meeting isn't available anymore."
export const CANCELLED_ERROR = "This meeting was cancelled."
export const CHECK_IN_CLOSED = "Check-in isn't open right now."

export const EMPTY_LIST = "No meetings yet."
export const NO_MINUTES = "No minutes yet."
export const CANCELLED_BANNER = "This meeting was cancelled."
export const MEETING_CANCELLED = "Meeting cancelled"
export const MEETING_RESTORED = "Meeting restored"
export const ATTENDANCE_UPDATED = "Attendance updated"
export const MINUTES_SAVED = "Minutes saved"
export const ITEM_REMOVED = "Action item removed"
export const ONLINE = "Online"

// --- Times -----------------------------------------------------------------------------

export type TimeCheck =
  | { ok: true; startsAt: Date; endsAt: Date }
  | { ok: false; error: string; field: "date" | "start" | "end" }

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * Manila date + "HH:MM" start/end → instants. An end earlier than the start means the next
 * day (10:00 PM – 1:00 AM) as long as the meeting stays within 8 hours; equal times never.
 */
export function meetingTimes(day: string, start: string, end: string): TimeCheck {
  if (!DAY_RE.test(day)) return { ok: false, error: DATE_REQUIRED, field: "date" }
  if (!TIME_RE.test(start)) return { ok: false, error: TIME_REQUIRED, field: "start" }
  if (!TIME_RE.test(end)) return { ok: false, error: TIME_REQUIRED, field: "end" }
  const startsAt = manilaDateTime(day, start)
  let endsAt = manilaDateTime(day, end)
  if (endsAt.getTime() === startsAt.getTime()) {
    return { ok: false, error: END_BEFORE_START, field: "end" }
  }
  if (endsAt < startsAt) {
    const nextDay = manilaDateTime(addDays(day, 1), end)
    if (nextDay.getTime() - startsAt.getTime() > MAX_HOURS * HOUR) {
      return { ok: false, error: END_BEFORE_START, field: "end" }
    }
    endsAt = nextDay
  }
  if (endsAt.getTime() - startsAt.getTime() > MAX_HOURS * HOUR) {
    return { ok: false, error: TOO_LONG, field: "end" }
  }
  return { ok: true, startsAt, endsAt }
}

/** Optional pasted link: blank → null; otherwise https only (same rule as task links). */
export function checkMeetingLink(
  raw: string | null | undefined,
): { ok: true; url: string | null } | { ok: false; error: string } {
  const v = (raw ?? "").trim()
  if (!v) return { ok: true, url: null }
  const res = validateLink(v)
  return res.ok ? { ok: true, url: res.url } : { ok: false, error: LINK_ERROR }
}

/** Blank → null, trimmed otherwise. */
export function cleanText(v: string | null | undefined): string | null {
  const t = (v ?? "").trim()
  return t ? t : null
}

/** Form defaults for a new meeting: the next full hour (Manila), 60 minutes. */
export function defaultTimes(now: Date): { day: string; start: string; end: string } {
  const next = new Date(Math.floor(now.getTime() / HOUR) * HOUR + HOUR)
  return {
    day: manilaDay(next),
    start: manilaTime(next),
    end: manilaTime(new Date(next.getTime() + HOUR)),
  }
}

/** Form values for an existing meeting (Manila date + times). */
export function manilaFormTimes(m: { startsAt: Date; endsAt: Date }) {
  return { day: manilaDay(m.startsAt), start: manilaTime(m.startsAt), end: manilaTime(m.endsAt) }
}

/** "Duplicate": same Manila times one week later. */
export function duplicateTimes(m: { startsAt: Date; endsAt: Date }) {
  return {
    day: addDays(manilaDay(m.startsAt), 7),
    start: manilaTime(m.startsAt),
    end: manilaTime(m.endsAt),
  }
}

// --- Phase and check-in ----------------------------------------------------------------

export type MeetingTimes = { startsAt: Date; endsAt: Date; cancelledAt?: Date | null }
export type MeetingPhase = "upcoming" | "now" | "past" | "cancelled"

export function meetingPhase(m: MeetingTimes, now: Date): MeetingPhase {
  if (m.cancelledAt) return "cancelled"
  if (now < m.startsAt) return "upcoming"
  if (now < m.endsAt) return "now"
  return "past"
}

export function checkInOpensAt(m: { startsAt: Date }): Date {
  return new Date(m.startsAt.getTime() - CHECK_IN_OPENS_MS)
}

/** Open from start − 15 min until the end (exclusive); never for cancelled meetings. */
export function isCheckInOpen(m: MeetingTimes, now: Date): boolean {
  if (m.cancelledAt) return false
  return now >= checkInOpensAt(m) && now < m.endsAt
}

/** Status for a check-in at `at` (server clock): by start + 10 min = present. */
export function checkInStatus(startsAt: Date, at: Date): "present" | "late" {
  return at.getTime() <= startsAt.getTime() + LATE_AFTER_MS ? "present" : "late"
}

/** Shown status: stored row wins; no row = "pending" until the end, then "absent". */
export type ShownStatus = AttendanceStatus | "absent" | "pending"

export function shownStatus(
  row: { status: AttendanceStatus } | null | undefined,
  m: MeetingTimes,
  now: Date,
): ShownStatus {
  if (row) return row.status
  return !m.cancelledAt && now >= m.endsAt ? "absent" : "pending"
}

export const STATUS_LABEL: Record<ShownStatus, string> = {
  present: "Present",
  late: "Late",
  excused: "Excused",
  absent: "Absent",
  pending: "Not checked in",
}

/** Choices in the Leader's correction select (Absent = no row). */
export const CORRECTION_CHOICES = ["present", "late", "excused", "absent"] as const
export type Correction = (typeof CORRECTION_CHOICES)[number]

/** Leaders correct attendance only once the meeting has started (and it isn't cancelled). */
export function canCorrectAttendance(m: MeetingTimes, now: Date): boolean {
  return !m.cancelledAt && now >= m.startsAt
}

export type CheckInLine =
  | { kind: "opens"; text: string }
  | { kind: "button" }
  | { kind: "checkedIn"; text: string }
  | { kind: "status"; status: ShownStatus }
  | { kind: "none" }

/** What the viewer sees in the check-in spot on the meeting page. */
export function checkInLine(
  m: MeetingTimes,
  mine: { status: AttendanceStatus; checkedInAt: Date | null } | null,
  now: Date,
  canCheckIn: boolean,
): CheckInLine {
  if (m.cancelledAt) return { kind: "none" }
  if (mine?.checkedInAt) return { kind: "checkedIn", text: checkedInText(mine.checkedInAt) }
  if (now >= m.endsAt) return { kind: "status", status: shownStatus(mine, m, now) }
  if (mine) return { kind: "status", status: mine.status }
  if (!canCheckIn) return { kind: "none" }
  if (now < checkInOpensAt(m)) return { kind: "opens", text: checkInOpensText(m, now) }
  return { kind: "button" }
}

export function checkInOpensText(m: { startsAt: Date }, now: Date): string {
  const at = checkInOpensAt(m)
  const time = formatTime(at)
  return manilaDay(at) === manilaDay(now)
    ? `Check-in opens at ${time}`
    : `Check-in opens ${formatWeekday(at)}, ${formatShortDate(at, now)} at ${time}`
}

export function checkedInText(at: Date): string {
  return `You checked in at ${formatTime(at)}`
}

export function checkedInToast(status: "present" | "late", at: Date): string {
  return status === "late"
    ? `Checked in at ${formatTime(at)} — marked Late`
    : `Checked in at ${formatTime(at)}`
}

// --- Text ------------------------------------------------------------------------------

/** "Thu, Nov 26 · 4:00 – 5:00 PM" (ranges across AM/PM keep both; adds year when needed). */
export function meetingWhen(m: { startsAt: Date; endsAt: Date }, now: Date): string {
  const s = formatTime(m.startsAt)
  const e = formatTime(m.endsAt)
  const sameMeridiem =
    manilaParts(m.startsAt).hour < 12 === manilaParts(m.endsAt).hour < 12 &&
    manilaDay(m.startsAt) === manilaDay(m.endsAt)
  const range = sameMeridiem ? `${s.replace(/ (AM|PM)$/, "")} – ${e}` : `${s} – ${e}`
  return `${formatWeekday(m.startsAt)}, ${formatShortDate(m.startsAt, now)} · ${range}`
}

/** "Thu 4:00 PM" (today: "Today 4:00 PM"; tomorrow: "Tomorrow 4:00 PM"). */
export function meetingShortWhen(startsAt: Date, now: Date): string {
  const day = manilaDay(startsAt)
  const today = manilaDay(now)
  const label =
    day === today
      ? "Today"
      : day === addDays(today, 1)
        ? "Tomorrow"
        : day < addDays(today, 7) && day > today
          ? formatWeekday(startsAt)
          : `${formatWeekday(startsAt)}, ${formatShortDate(startsAt, now)}`
  return `${label} ${formatTime(startsAt)}`
}

/** "Thu, Nov 26, 4:00 PM" for notifications. */
export function meetingStartText(startsAt: Date, now: Date): string {
  return `${formatWeekday(startsAt)}, ${formatShortDate(startsAt, now)}, ${formatTime(startsAt)}`
}

export function googleOtherLeaderNote(ownerName: string): string {
  return `This meeting is on ${ownerName}'s Google Calendar; changes here won't update it.`
}

/** Upcoming soonest first; past newest first; cancelled stay in their time slot. */
export function splitMeetings<T extends MeetingTimes>(rows: T[], now: Date) {
  const upcoming = rows
    .filter((m) => m.endsAt > now)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const past = rows
    .filter((m) => m.endsAt <= now)
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
  return { upcoming, past }
}

// --- Attendance --------------------------------------------------------------------------

export type Membership = {
  userId: string
  role: MemberRole
  joinedAt: Date
  removedAt: Date | null
}

/** Was this membership row active during the meeting? */
function coversMeeting(r: Membership, m: MeetingTimes): boolean {
  return r.joinedAt < m.endsAt && (!r.removedAt || r.removedAt > m.startsAt)
}

/** Counted roles: Leaders and Members. Advisers may check in but are listed separately. */
export function countsTowardAttendance(role: MemberRole): boolean {
  return role === "leader" || role === "member"
}

export type AttendancePerson = { userId: string; role: MemberRole }

/**
 * Who appears on a meeting's attendance list.
 * Main list: Leaders/Members active during the meeting (for upcoming ones: active now), plus
 * anyone else with a stored row (removed or deleted users keep their row).
 * Advisers: only those with a stored row.
 */
export function attendancePeople(
  m: MeetingTimes,
  memberships: Membership[],
  rows: { userId: string }[],
  now: Date,
): { main: AttendancePerson[]; advisers: AttendancePerson[] } {
  const withRow = new Set(rows.map((r) => r.userId))
  const roleOf = new Map<string, MemberRole>()
  const upcoming = now < m.startsAt
  // Latest membership row first so the current role wins.
  const sorted = [...memberships].sort((a, b) => b.joinedAt.getTime() - a.joinedAt.getTime())
  const main: AttendancePerson[] = []
  const seen = new Set<string>()
  for (const r of sorted) {
    if (!roleOf.has(r.userId)) roleOf.set(r.userId, r.role)
    if (seen.has(r.userId) || !countsTowardAttendance(r.role)) continue
    const active = upcoming ? !r.removedAt : coversMeeting(r, m)
    if (active || withRow.has(r.userId)) {
      main.push({ userId: r.userId, role: r.role })
      seen.add(r.userId)
    }
  }
  const advisers: AttendancePerson[] = []
  for (const userId of withRow) {
    if (seen.has(userId)) continue
    const role = roleOf.get(userId) ?? "member"
    if (role === "adviser") advisers.push({ userId, role })
    else main.push({ userId, role })
    seen.add(userId)
  }
  return { main, advisers }
}

/** "Attendance 4 of 5": main-list people present or late / main-list total. */
export function attendanceCount(
  main: AttendancePerson[],
  rows: { userId: string; status: AttendanceStatus }[],
): { attended: number; total: number } {
  const ids = new Set(main.map((p) => p.userId))
  const attended = rows.filter((r) => ids.has(r.userId) && r.status !== "excused").length
  return { attended, total: main.length }
}

export type RateMeeting = MeetingTimes & { id: string; archivedAt?: Date | null }
export type Rate = { attended: number; held: number }

/** Was this meeting held inside [from, to)? (not cancelled/archived, started in range, ended by `to`) */
export function heldInRange(m: RateMeeting, from: Date | null, to: Date): boolean {
  if (m.cancelledAt || m.archivedAt) return false
  if (from && m.startsAt < from) return false
  return m.startsAt < to && m.endsAt <= to
}

/**
 * Per-person "Meetings" numbers for a range: held = meetings held while the person was a
 * Leader/Member (Excused ones don't count against them); attended = present or late.
 */
export function attendanceRates(
  meetings: RateMeeting[],
  memberships: Membership[],
  rows: { meetingId: string; userId: string; status: AttendanceStatus }[],
  range: { from: Date | null; to: Date },
): Map<string, Rate> {
  const byKey = new Map(rows.map((r) => [`${r.meetingId}:${r.userId}`, r.status]))
  const out = new Map<string, Rate>()
  const held = meetings.filter((m) => heldInRange(m, range.from, range.to))
  const people = new Set(memberships.map((r) => r.userId))
  for (const userId of people) {
    const mine = memberships.filter((r) => r.userId === userId && countsTowardAttendance(r.role))
    const rate: Rate = { attended: 0, held: 0 }
    for (const m of held) {
      if (!mine.some((r) => coversMeeting(r, m))) continue
      const status = byKey.get(`${m.id}:${userId}`)
      if (status === "excused") continue
      rate.held += 1
      if (status === "present" || status === "late") rate.attended += 1
    }
    out.set(userId, rate)
  }
  return out
}

/** "5/6", or "—" when no meeting was held for this person. */
export function rateText(rate: Rate | null | undefined): string {
  return rate && rate.held > 0 ? `${rate.attended}/${rate.held}` : "—"
}

export function rateTitle(rate: Rate | null | undefined): string {
  return rate && rate.held > 0
    ? `Attended ${rate.attended} of ${rate.held} meeting${rate.held === 1 ? "" : "s"}`
    : "No meetings held"
}

// --- Action items → tasks ----------------------------------------------------------------

export type ActionItem = {
  id: string
  text: string
  assigneeId: string | null
  dueDate: string | null
  taskId: string | null
}

export type TaskFromItem =
  | {
      ok: true
      input: {
        title: string
        assigneeId: string | null
        dueDate: string | null
        description: string
      }
    }
  | { ok: false; error: string }

/** Map an action item to createTask input. Assignee must still be an active non-Adviser member. */
export function actionItemToTask(
  item: ActionItem,
  m: { title: string; startsAt: Date },
  assignable: ReadonlySet<string>,
  now: Date,
): TaskFromItem {
  if (item.taskId) return { ok: false, error: ALREADY_A_TASK }
  if (item.assigneeId && !assignable.has(item.assigneeId)) {
    return { ok: false, error: PICK_ACTIVE_MEMBER }
  }
  return {
    ok: true,
    input: {
      title: item.text.trim().slice(0, MAX_ITEM),
      assigneeId: item.assigneeId,
      dueDate: item.dueDate,
      description: `From the meeting “${m.title}” on ${formatShortDate(m.startsAt, now)}.`,
    },
  }
}

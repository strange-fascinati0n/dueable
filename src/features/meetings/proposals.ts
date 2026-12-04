// Pure rules for meeting proposals (1–3 time options, Free/Busy answers, Make official) and
// "I can't attend" notices. No database or network here.
import { formatDate, formatShortDate, formatTime, formatWeekday, manilaDay } from "@/lib/format"
import type { MemberRole, ProposalAnswer } from "@/server/db/schema"
import { can } from "@/server/permissions"
import { CANCELLED_ERROR, countsTowardAttendance, meetingTimes, type TimeCheck } from "./service"

export type { ProposalAnswer }

export const MAX_OPTIONS = 3
export const MAX_REASON = 200

export const NO_OPTIONS = "Add at least one time."
export const TOO_MANY_OPTIONS = "Up to 3 times."
export const PAST_TIME = "Pick a time that hasn't passed."
export const SAME_TIME = "Each time must be different."
export const PROPOSAL_NOT_FOUND = "That proposal isn't available anymore."
export const PROPOSAL_CLOSED = "This proposal isn't open anymore."
export const ALREADY_OFFICIAL = "This proposal is already official."
export const OPTION_GONE = "That time isn't available anymore."
export const TIME_PASSED = "This time has passed."
export const REASON_REQUIRED = "Write a short reason."
export const REASON_TOO_LONG = `Keep the reason under ${MAX_REASON} characters.`
export const REASON_INVALID = "Remove special characters from the reason."
export const NOTICE_CLOSED = "This meeting has already started."
export const NOTICE_ADVISER = "Advisers don't count for attendance."

export const PROPOSAL_WITHDRAWN = "Proposal withdrawn"
export const PROPOSAL_RESTORED = "Proposal restored"
export const PROPOSAL_SENT = "Proposal sent"
export const MEETING_OFFICIAL = "Meeting is official."
export const WITHDRAWN_BANNER = "This proposal was withdrawn."
export const WITHDRAW_CONFIRM = "Withdraw this proposal? People won't be able to answer."
export const NOTICE_SENT = "Sent to the Leaders"
export const NOTICE_WITHDRAWN = "Notice withdrawn"
export const NOTICE_DIALOG_TITLE = "Tell the Leaders you can't attend"
export const NOTICE_REASON_LABEL = "Reason (only Leaders see this)"

// --- State -----------------------------------------------------------------------------------

export type ProposalState = "open" | "official" | "withdrawn" | "expired"

export const STATE_LABEL: Record<ProposalState, string> = {
  open: "Proposed",
  official: "Made official",
  expired: "Not scheduled",
  withdrawn: "Withdrawn",
}

export type ProposalFlags = {
  meetingId: string | null
  withdrawnAt: Date | null
  archivedAt?: Date | null
}
export type ProposalOption = {
  id: string
  startsAt: Date
  endsAt: Date
  archivedAt?: Date | null
}

/** An option "has passed" once it has started (server clock). */
export function optionPassed(o: { startsAt: Date }, now: Date): boolean {
  return o.startsAt.getTime() <= now.getTime()
}

export function activeOptions<T extends ProposalOption>(options: T[]): T[] {
  return options
    .filter((o) => !o.archivedAt)
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
}

/** Active options that haven't started yet (the ones people can still answer). */
export function futureOptions<T extends ProposalOption>(options: T[], now: Date): T[] {
  return activeOptions(options).filter((o) => !optionPassed(o, now))
}

/** Official wins; then withdrawn (or archived); expired = every active option has passed. */
export function proposalState(
  p: ProposalFlags,
  options: ProposalOption[],
  now: Date,
): ProposalState {
  if (p.meetingId) return "official"
  if (p.withdrawnAt || p.archivedAt) return "withdrawn"
  return futureOptions(options, now).length ? "open" : "expired"
}

// --- Options (form) --------------------------------------------------------------------------

export type OptionInput = { id?: string | null; day: string; start: string; end: string }

export type CheckedOption = {
  /** Existing option kept as-is (same times). */
  keepId: string | null
  startsAt: Date
  endsAt: Date
  position: number
}

export type OptionsCheck =
  | { ok: true; options: CheckedOption[] }
  | { ok: false; error: string; index: number | null; field?: "date" | "start" | "end" }

/**
 * 1–3 options; same time rules as meetings (end before start = next day, ≤ 8 h). A new or
 * re-timed option must start in the future; an unchanged existing one may have passed.
 */
export function checkOptions(
  inputs: OptionInput[],
  existing: ProposalOption[],
  now: Date,
): OptionsCheck {
  if (!inputs.length) return { ok: false, error: NO_OPTIONS, index: null }
  if (inputs.length > MAX_OPTIONS) return { ok: false, error: TOO_MANY_OPTIONS, index: null }
  const byId = new Map(activeOptions(existing).map((o) => [o.id, o]))
  const out: CheckedOption[] = []
  for (const [index, o] of inputs.entries()) {
    const t: TimeCheck = meetingTimes(o.day, o.start, o.end)
    if (!t.ok) return { ok: false, error: t.error, index, field: t.field }
    const before = o.id ? byId.get(o.id) : undefined
    const same =
      before &&
      before.startsAt.getTime() === t.startsAt.getTime() &&
      before.endsAt.getTime() === t.endsAt.getTime()
    if (!same && optionPassed(t, now)) {
      return { ok: false, error: PAST_TIME, index, field: "date" }
    }
    const dup = out.some(
      (x) =>
        x.startsAt.getTime() === t.startsAt.getTime() && x.endsAt.getTime() === t.endsAt.getTime(),
    )
    if (dup) return { ok: false, error: SAME_TIME, index, field: "start" }
    out.push({
      keepId: same ? before.id : null,
      startsAt: t.startsAt,
      endsAt: t.endsAt,
      position: index,
    })
  }
  return { ok: true, options: out }
}

export type OptionDiff = {
  keep: { id: string; position: number }[]
  add: { startsAt: Date; endsAt: Date; position: number }[]
  /** Removed or re-timed options (archived; their answers no longer show). */
  archive: string[]
  /** Re-timed options only (for the confirm). */
  changed: string[]
  /** A time was added or changed → "New times for …" bell. */
  timesChanged: boolean
}

/**
 * Existing active options vs the checked form. A form row that pointed at an existing option
 * but has new times counts as "changed" (archived + re-added).
 */
export function diffOptions(
  existing: ProposalOption[],
  inputs: OptionInput[],
  checked: CheckedOption[],
): OptionDiff {
  const active = activeOptions(existing)
  const keep = checked.filter((c) => c.keepId).map((c) => ({ id: c.keepId!, position: c.position }))
  const kept = new Set(keep.map((k) => k.id))
  const add = checked
    .filter((c) => !c.keepId)
    .map(({ startsAt, endsAt, position }) => ({ startsAt, endsAt, position }))
  const archive = active.filter((o) => !kept.has(o.id)).map((o) => o.id)
  const pointed = new Set(inputs.map((i) => i.id).filter(Boolean) as string[])
  const changed = archive.filter((id) => pointed.has(id))
  return { keep, add, archive, changed, timesChanged: add.length > 0 }
}

/** Answers that a save would clear (re-timed options only). */
export function clearedAnswerCount(changed: string[], answerCounts: Map<string, number>): number {
  return changed.reduce((n, id) => n + (answerCounts.get(id) ?? 0), 0)
}

/** "Change this time? 3 answers for it will be cleared." (plural for several changed times). */
export function clearConfirmText(changedTimes: number, answers: number): string {
  const a = `${answers} answer${answers === 1 ? "" : "s"}`
  return changedTimes === 1
    ? `Change this time? ${a} for it will be cleared.`
    : `Change these times? ${a} for them will be cleared.`
}

// --- Answers -----------------------------------------------------------------------------------

/** Why this answer can't be saved, or null. Server clock only. */
export function answerError(input: {
  role: MemberRole | null
  state: ProposalState
  option: ProposalOption | null
  now: Date
}): string | null {
  if (!can(input.role, "meeting.respond")) return PROPOSAL_NOT_FOUND
  if (input.state === "official" || input.state === "withdrawn") return PROPOSAL_CLOSED
  if (!input.option || input.option.archivedAt) return OPTION_GONE
  if (optionPassed(input.option, input.now)) return TIME_PASSED
  return null
}

/** Why Make official is refused for this option, or null. */
export function makeOfficialError(input: {
  state: ProposalState
  option: ProposalOption | null
  now: Date
}): string | null {
  if (input.state === "official") return ALREADY_OFFICIAL
  if (input.state === "withdrawn") return PROPOSAL_CLOSED
  if (!input.option || input.option.archivedAt) return OPTION_GONE
  if (optionPassed(input.option, input.now)) return TIME_PASSED
  return null
}

// --- Tallies -----------------------------------------------------------------------------------

export type ProposalPerson = { userId: string; role: MemberRole; name: string }
export type AnswerRow = { optionId: string; userId: string; answer: ProposalAnswer }

export type OptionTally = {
  free: ProposalPerson[]
  busy: ProposalPerson[]
  none: ProposalPerson[]
  advisers: { person: ProposalPerson; answer: ProposalAnswer | null }[]
}

const byName = (a: ProposalPerson, b: ProposalPerson) => a.name.localeCompare(b.name)

/** Leaders + Members split by answer; Advisers listed separately (not counted). */
export function optionTally(
  optionId: string,
  people: ProposalPerson[],
  answers: AnswerRow[],
): OptionTally {
  const mine = new Map(
    answers.filter((a) => a.optionId === optionId).map((a) => [a.userId, a.answer]),
  )
  const t: OptionTally = { free: [], busy: [], none: [], advisers: [] }
  for (const p of [...people].sort(byName)) {
    const a = mine.get(p.userId) ?? null
    if (!countsTowardAttendance(p.role)) t.advisers.push({ person: p, answer: a })
    else if (a === "free") t.free.push(p)
    else if (a === "busy") t.busy.push(p)
    else t.none.push(p)
  }
  return t
}

/** "5 free · 1 busy · 2 no answer". */
export function summaryText(t: OptionTally): string {
  return `${t.free.length} free · ${t.busy.length} busy · ${t.none.length} no answer`
}

/** Most Free (ties: fewest Busy, then earliest); only with ≥ 2 options and ≥ 1 Free. */
export function mostFreeOptionId(
  options: ProposalOption[],
  tallies: Map<string, OptionTally>,
): string | null {
  if (options.length < 2) return null
  let best: { id: string; free: number; busy: number; at: number } | null = null
  for (const o of options) {
    const t = tallies.get(o.id)
    const cur = {
      id: o.id,
      free: t?.free.length ?? 0,
      busy: t?.busy.length ?? 0,
      at: o.startsAt.getTime(),
    }
    if (
      !best ||
      cur.free > best.free ||
      (cur.free === best.free && cur.busy < best.busy) ||
      (cur.free === best.free && cur.busy === best.busy && cur.at < best.at)
    ) {
      best = cur
    }
  }
  return best && best.free > 0 ? best.id : null
}

/** Has this person answered every future option? */
export function hasAnsweredAll(userId: string, futureIds: string[], answers: AnswerRow[]) {
  const mine = new Set(answers.filter((a) => a.userId === userId).map((a) => a.optionId))
  return futureIds.every((id) => mine.has(id))
}

/** "4 of 6 answered": Leaders + Members who answered every future option. */
export function answeredCount(
  futureIds: string[],
  people: ProposalPerson[],
  answers: AnswerRow[],
): { answered: number; total: number } {
  const counted = people.filter((p) => countsTowardAttendance(p.role))
  const answered = counted.filter((p) => hasAnsweredAll(p.userId, futureIds, answers)).length
  return { answered, total: counted.length }
}

/** Names of everyone (Advisers included) who marked this option Busy. */
export function busyNames(optionId: string, people: ProposalPerson[], answers: AnswerRow[]) {
  const busy = new Set(
    answers.filter((a) => a.optionId === optionId && a.answer === "busy").map((a) => a.userId),
  )
  return people
    .filter((p) => busy.has(p.userId))
    .sort(byName)
    .map((p) => p.name)
}

/** "2 busy at this time: Ana Reyes, Ben Cruz", or null. */
export function busyWarning(names: string[]): string | null {
  return names.length ? `${names.length} busy at this time: ${names.join(", ")}` : null
}

/**
 * Home attention: open proposals where the viewer still has an unanswered future option.
 * One entry per proposal with its future options (for the "2 options · Dec 10–11" line).
 */
export function proposalsToAnswer<
  P extends ProposalFlags & { id: string; title: string; options: ProposalOption[] },
>(
  proposals: P[],
  answers: AnswerRow[],
  viewerId: string,
  now: Date,
): { id: string; title: string; options: ProposalOption[] }[] {
  return proposals
    .filter((p) => proposalState(p, p.options, now) === "open")
    .map((p) => ({ p, future: futureOptions(p.options, now) }))
    .filter(
      ({ future }) =>
        !hasAnsweredAll(
          viewerId,
          future.map((o) => o.id),
          answers,
        ),
    )
    .map(({ p, future }) => ({ id: p.id, title: p.title, options: future }))
}

// --- Text --------------------------------------------------------------------------------------

/** "3 options · Dec 10–12" / "1 option · Dec 10" / "2 options · Dec 30–Jan 2". */
export function optionsRangeText(options: { startsAt: Date }[], now: Date): string {
  const n = options.length
  const count = `${n} option${n === 1 ? "" : "s"}`
  if (!n) return count
  const sorted = [...options].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const first = sorted[0].startsAt
  const last = sorted[n - 1].startsAt
  const a = formatShortDate(first, now)
  if (manilaDay(first) === manilaDay(last)) return `${count} · ${a}`
  const b = formatShortDate(last, now)
  const sameMonth = manilaDay(first).slice(0, 7) === manilaDay(last).slice(0, 7)
  const range = sameMonth ? `${a}–${manilaDay(last).slice(8).replace(/^0/, "")}` : `${a}–${b}`
  return `${count} · ${range}`
}

/** "Proposed by Carlo Mendoza · Dec 4, 2026". */
export function proposedByText(name: string, createdAt: Date): string {
  return `Proposed by ${name} · ${formatDate(createdAt)}`
}

/** "Made official for Thu, Dec 10 · 3:00 PM". */
export function officialBannerText(startsAt: Date, now: Date): string {
  return `Made official for ${formatWeekday(startsAt)}, ${formatShortDate(startsAt, now)} · ${formatTime(startsAt)}`
}

/** Calendar chip label for screen readers: "Proposed: Defense prep, Thu Dec 10, 3:00 PM". */
export function proposalChipLabel(title: string, startsAt: Date, now: Date): string {
  return `Proposed: ${title}, ${formatWeekday(startsAt)} ${formatShortDate(startsAt, now)}, ${formatTime(startsAt)}`
}

export function attentionTitle(title: string): string {
  return `Pick your free times: ${title}`
}

// --- List row chips ----------------------------------------------------------------------------

export type RowChip =
  | { kind: "needed"; text: "Answer needed" }
  | { kind: "answered"; text: "Answer recorded" }
  | { kind: "count"; text: string }
  | { kind: "notScheduled"; text: "Not scheduled" }

/** The chip on a proposal row in the Meetings list, per role and state. */
export function proposalRowChip(input: {
  role: MemberRole
  viewerId: string
  state: ProposalState
  futureIds: string[]
  people: ProposalPerson[]
  answers: AnswerRow[]
}): RowChip | null {
  if (input.state === "expired") return { kind: "notScheduled", text: "Not scheduled" }
  if (input.state !== "open") return null
  if (input.role === "leader") {
    const c = answeredCount(input.futureIds, input.people, input.answers)
    return { kind: "count", text: `${c.answered} of ${c.total} answered` }
  }
  return hasAnsweredAll(input.viewerId, input.futureIds, input.answers)
    ? { kind: "answered", text: "Answer recorded" }
    : { kind: "needed", text: "Answer needed" }
}

/** Chip on an upcoming official meeting row: Leaders see the count, a Member sees their own. */
export function noticeRowChip(input: {
  role: MemberRole
  viewerId: string
  noticeUserIds: string[]
}): string | null {
  if (input.role === "leader") {
    const n = input.noticeUserIds.length
    return n ? `${n} can't attend` : null
  }
  if (input.role === "member" && input.noticeUserIds.includes(input.viewerId)) {
    return "You can't attend"
  }
  return null
}

// --- "I can't attend" ----------------------------------------------------------------------------

// Control characters except tab/newline are refused; newlines and runs of spaces collapse.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

export function checkReason(
  raw: string | null | undefined,
): { ok: true; reason: string } | { ok: false; error: string } {
  const s = raw ?? ""
  if (CONTROL.test(s)) return { ok: false, error: REASON_INVALID }
  const reason = s.replace(/\s+/g, " ").trim()
  if (!reason) return { ok: false, error: REASON_REQUIRED }
  if (reason.length > MAX_REASON) return { ok: false, error: REASON_TOO_LONG }
  return { ok: true, reason }
}

/** Why a notice can't be sent/changed/withdrawn now, or null. Allowed until the start. */
export function noticeError(input: {
  role: MemberRole | null
  meeting: { startsAt: Date; cancelledAt: Date | null }
  now: Date
}): string | null {
  if (!can(input.role, "meeting.cantAttend")) return NOTICE_ADVISER
  if (input.meeting.cancelledAt) return CANCELLED_ERROR
  if (input.now.getTime() >= input.meeting.startsAt.getTime()) return NOTICE_CLOSED
  return null
}

export function noticeCardText(reason: string): string {
  return `You told the Leaders you can't attend: ${reason}`
}

export function leaderNoteText(reason: string): string {
  return `Can't attend: ${reason}`
}

import { describe, expect, it } from "vitest"
import { manilaDateTime } from "@/lib/format"
import {
  ALREADY_OFFICIAL,
  answerError,
  answeredCount,
  type AnswerRow,
  busyNames,
  busyWarning,
  checkOptions,
  checkReason,
  clearConfirmText,
  clearedAnswerCount,
  diffOptions,
  makeOfficialError,
  MAX_REASON,
  mostFreeOptionId,
  NO_OPTIONS,
  NOTICE_ADVISER,
  NOTICE_CLOSED,
  noticeRowChip,
  noticeError,
  officialBannerText,
  OPTION_GONE,
  optionsRangeText,
  optionTally,
  PAST_TIME,
  PROPOSAL_CLOSED,
  PROPOSAL_NOT_FOUND,
  proposalChipLabel,
  proposalRowChip,
  proposalState,
  proposalsToAnswer,
  proposedByText,
  type ProposalPerson,
  REASON_INVALID,
  REASON_REQUIRED,
  REASON_TOO_LONG,
  SAME_TIME,
  summaryText,
  TIME_PASSED,
  TOO_MANY_OPTIONS,
} from "./proposals"
import { CANCELLED_ERROR, END_BEFORE_START, TOO_LONG } from "./service"

const at = (day: string, time: string) => manilaDateTime(day, time)
const now = at("2026-12-04", "10:00")
const opt = (id: string, day: string, s: string, e: string, archivedAt: Date | null = null) => ({
  id,
  startsAt: at(day, s),
  endsAt: at(day, e),
  archivedAt,
})
const A = opt("a", "2026-12-10", "15:00", "16:00")
const B = opt("b", "2026-12-11", "13:00", "14:00")
const PAST = opt("p", "2026-12-03", "13:00", "14:00")
const open = { meetingId: null, withdrawnAt: null }

describe("proposal state", () => {
  it("open while any active option is in the future", () => {
    expect(proposalState(open, [A, PAST], now)).toBe("open")
  })
  it("expired when every active option has passed (archived ones ignored)", () => {
    expect(proposalState(open, [PAST], now)).toBe("expired")
    expect(proposalState(open, [PAST, { ...A, archivedAt: now }], now)).toBe("expired")
    expect(proposalState(open, [], now)).toBe("expired")
  })
  it("an option that has started counts as passed", () => {
    expect(proposalState(open, [A], A.startsAt)).toBe("expired")
  })
  it("official wins, then withdrawn", () => {
    expect(proposalState({ meetingId: "m", withdrawnAt: now }, [A], now)).toBe("official")
    expect(proposalState({ meetingId: null, withdrawnAt: now }, [A], now)).toBe("withdrawn")
    expect(proposalState({ ...open, archivedAt: now }, [A], now)).toBe("withdrawn")
  })
})

describe("option rules", () => {
  const row = (day: string, start: string, end: string, id?: string) => ({ id, day, start, end })
  it("needs 1–3 options", () => {
    expect(checkOptions([], [], now)).toMatchObject({ ok: false, error: NO_OPTIONS })
    const four = Array.from({ length: 4 }, (_, i) => row(`2026-12-1${i}`, "10:00", "11:00"))
    expect(checkOptions(four, [], now)).toMatchObject({ ok: false, error: TOO_MANY_OPTIONS })
    expect(checkOptions(four.slice(0, 3), [], now).ok).toBe(true)
  })
  it("new times must be in the future", () => {
    expect(checkOptions([row("2026-12-04", "09:00", "10:00")], [], now)).toMatchObject({
      ok: false,
      error: PAST_TIME,
      index: 0,
    })
  })
  it("same rules as meetings: ≤ 8 h, end before start = next day", () => {
    expect(checkOptions([row("2026-12-10", "08:00", "16:01")], [], now)).toMatchObject({
      error: TOO_LONG,
    })
    const r = checkOptions([row("2026-12-10", "22:00", "01:00")], [], now)
    expect(r.ok && r.options[0].endsAt.toISOString()).toBe(at("2026-12-11", "01:00").toISOString())
    expect(checkOptions([row("2026-12-10", "16:00", "15:00")], [], now)).toMatchObject({
      error: END_BEFORE_START,
    })
  })
  it("an unchanged existing option may have passed; a re-timed one may not", () => {
    const keep = checkOptions([row("2026-12-03", "13:00", "14:00", "p")], [PAST], now)
    expect(keep).toMatchObject({ ok: true, options: [{ keepId: "p" }] })
    expect(checkOptions([row("2026-12-03", "15:00", "16:00", "p")], [PAST], now)).toMatchObject({
      error: PAST_TIME,
    })
  })
  it("refuses two identical times", () => {
    const r = checkOptions(
      [row("2026-12-10", "15:00", "16:00"), row("2026-12-10", "15:00", "16:00")],
      [],
      now,
    )
    expect(r).toMatchObject({ ok: false, error: SAME_TIME, index: 1 })
  })
  it("diff: keep, re-time (archive + add), remove, add", () => {
    const inputs = [
      row("2026-12-10", "15:00", "16:00", "a"), // kept
      row("2026-12-12", "13:00", "14:00", "b"), // re-timed
      row("2026-12-14", "09:00", "10:00"), // new
    ]
    const c = checkOptions(inputs, [A, B, PAST], now)
    if (!c.ok) throw new Error(c.error)
    const d = diffOptions([A, B, PAST], inputs, c.options)
    expect(d.keep).toEqual([{ id: "a", position: 0 }])
    expect(d.add).toHaveLength(2)
    expect(d.archive.sort()).toEqual(["b", "p"])
    expect(d.changed).toEqual(["b"])
    expect(d.timesChanged).toBe(true)
  })
  it("changing a time clears that option's answers (counted for the confirm)", () => {
    const counts = new Map([
      ["a", 2],
      ["b", 3],
    ])
    expect(clearedAnswerCount(["b"], counts)).toBe(3)
    expect(clearConfirmText(1, 3)).toBe("Change this time? 3 answers for it will be cleared.")
    expect(clearConfirmText(1, 1)).toBe("Change this time? 1 answer for it will be cleared.")
    expect(clearConfirmText(2, 5)).toBe("Change these times? 5 answers for them will be cleared.")
  })
  it("removing only (no new/changed time) sends no bell", () => {
    const inputs = [row("2026-12-10", "15:00", "16:00", "a")]
    const c = checkOptions(inputs, [A, B], now)
    if (!c.ok) throw new Error(c.error)
    expect(diffOptions([A, B], inputs, c.options)).toMatchObject({
      archive: ["b"],
      changed: [],
      timesChanged: false,
    })
  })
})

describe("answers allowed", () => {
  it("only open proposals, future active options, with meeting.respond", () => {
    const base = { role: "member" as const, state: "open" as const, option: A, now }
    expect(answerError(base)).toBeNull()
    expect(answerError({ ...base, role: "adviser" })).toBeNull()
    expect(answerError({ ...base, role: null })).toBe(PROPOSAL_NOT_FOUND)
    expect(answerError({ ...base, state: "official" })).toBe(PROPOSAL_CLOSED)
    expect(answerError({ ...base, state: "withdrawn" })).toBe(PROPOSAL_CLOSED)
    expect(answerError({ ...base, option: PAST })).toBe(TIME_PASSED)
    expect(answerError({ ...base, option: { ...A, archivedAt: now } })).toBe(OPTION_GONE)
    expect(answerError({ ...base, option: null })).toBe(OPTION_GONE)
  })
})

describe("make official", () => {
  it("refused for past, archived, withdrawn or already-official", () => {
    expect(makeOfficialError({ state: "open", option: A, now })).toBeNull()
    expect(makeOfficialError({ state: "open", option: PAST, now })).toBe(TIME_PASSED)
    expect(makeOfficialError({ state: "expired", option: PAST, now })).toBe(TIME_PASSED)
    expect(makeOfficialError({ state: "open", option: { ...A, archivedAt: now }, now })).toBe(
      OPTION_GONE,
    )
    expect(makeOfficialError({ state: "withdrawn", option: A, now })).toBe(PROPOSAL_CLOSED)
    expect(makeOfficialError({ state: "official", option: A, now })).toBe(ALREADY_OFFICIAL)
  })
})

const people: ProposalPerson[] = [
  { userId: "carlo", role: "leader", name: "Carlo Mendoza" },
  { userId: "ana", role: "member", name: "Ana Reyes" },
  { userId: "ben", role: "member", name: "Ben Cruz" },
  { userId: "dina", role: "member", name: "Dina Lopez" },
  { userId: "prof", role: "adviser", name: "Prof. Santos" },
]
const answers: AnswerRow[] = [
  { optionId: "a", userId: "carlo", answer: "free" },
  { optionId: "a", userId: "ana", answer: "free" },
  { optionId: "a", userId: "prof", answer: "busy" },
  { optionId: "b", userId: "carlo", answer: "free" },
  { optionId: "b", userId: "ana", answer: "busy" },
  { optionId: "b", userId: "ben", answer: "busy" },
]

describe("summary counts", () => {
  it("Leaders + Members counted; Advisers listed separately", () => {
    const t = optionTally("a", people, answers)
    expect(summaryText(t)).toBe("2 free · 0 busy · 2 no answer")
    expect(t.none.map((p) => p.name)).toEqual(["Ben Cruz", "Dina Lopez"])
    expect(t.advisers).toEqual([{ person: people[4], answer: "busy" }])
    expect(summaryText(optionTally("b", people, answers))).toBe("1 free · 2 busy · 1 no answer")
  })
  it("4 of 6 answered: everyone who answered every future option, Advisers excluded", () => {
    expect(answeredCount(["a", "b"], people, answers)).toEqual({ answered: 2, total: 4 })
    expect(answeredCount(["b"], people, answers)).toEqual({ answered: 3, total: 4 })
  })
  it("busy names include Advisers; warning text", () => {
    expect(busyNames("a", people, answers)).toEqual(["Prof. Santos"])
    expect(busyWarning(busyNames("b", people, answers))).toBe(
      "2 busy at this time: Ana Reyes, Ben Cruz",
    )
    expect(busyWarning([])).toBeNull()
  })
})

describe("most free", () => {
  const tallies = (rows: AnswerRow[], ids: string[]) =>
    new Map(ids.map((id) => [id, optionTally(id, people, rows)]))
  const C = opt("c", "2026-12-12", "09:00", "10:00")
  it("most Free wins", () => {
    expect(mostFreeOptionId([A, B], tallies(answers, ["a", "b"]))).toBe("a")
  })
  it("tie on Free → fewest Busy", () => {
    const rows: AnswerRow[] = [
      { optionId: "a", userId: "ana", answer: "free" },
      { optionId: "a", userId: "ben", answer: "busy" },
      { optionId: "b", userId: "ana", answer: "free" },
    ]
    expect(mostFreeOptionId([A, B], tallies(rows, ["a", "b"]))).toBe("b")
  })
  it("tie on Free and Busy → earliest", () => {
    const rows: AnswerRow[] = [
      { optionId: "c", userId: "ana", answer: "free" },
      { optionId: "b", userId: "ben", answer: "free" },
    ]
    expect(mostFreeOptionId([C, B], tallies(rows, ["c", "b"]))).toBe("b")
  })
  it("no tag with one option or no Free answers", () => {
    expect(mostFreeOptionId([A], tallies(answers, ["a"]))).toBeNull()
    expect(mostFreeOptionId([A, B], tallies([], ["a", "b"]))).toBeNull()
  })
})

describe("row chips", () => {
  const base = { viewerId: "ben", state: "open" as const, futureIds: ["a", "b"], people, answers }
  it("Member/Adviser: Answer needed until every future option is answered", () => {
    expect(proposalRowChip({ ...base, role: "member" })?.text).toBe("Answer needed")
    expect(proposalRowChip({ ...base, role: "member", viewerId: "carlo" })?.text).toBe(
      "Answer recorded",
    )
    expect(proposalRowChip({ ...base, role: "adviser", viewerId: "prof" })?.text).toBe(
      "Answer needed",
    )
  })
  it("Leader: count of Leaders + Members", () => {
    expect(proposalRowChip({ ...base, role: "leader" })?.text).toBe("2 of 4 answered")
  })
  it("expired: Not scheduled; official/withdrawn: none", () => {
    expect(proposalRowChip({ ...base, role: "member", state: "expired" })?.text).toBe(
      "Not scheduled",
    )
    expect(proposalRowChip({ ...base, role: "leader", state: "official" })).toBeNull()
  })
  it("official meeting rows: Leader count, Member's own, Adviser nothing", () => {
    expect(noticeRowChip({ role: "leader", viewerId: "carlo", noticeUserIds: ["ana"] })).toBe(
      "1 can't attend",
    )
    expect(noticeRowChip({ role: "leader", viewerId: "carlo", noticeUserIds: [] })).toBeNull()
    expect(noticeRowChip({ role: "member", viewerId: "ana", noticeUserIds: ["ana"] })).toBe(
      "You can't attend",
    )
    expect(noticeRowChip({ role: "member", viewerId: "ben", noticeUserIds: ["ana"] })).toBeNull()
    expect(noticeRowChip({ role: "adviser", viewerId: "prof", noticeUserIds: ["ana"] })).toBeNull()
  })
})

describe("text", () => {
  it("range lines", () => {
    expect(optionsRangeText([A], now)).toBe("1 option · Dec 10")
    expect(optionsRangeText([B, A, opt("c", "2026-12-12", "09:00", "10:00")], now)).toBe(
      "3 options · Dec 10–12",
    )
    expect(optionsRangeText([A, opt("c", "2027-01-02", "09:00", "10:00")], now)).toBe(
      "2 options · Dec 10–Jan 2, 2027",
    )
  })
  it("header, banner and chip label", () => {
    expect(proposedByText("Carlo Mendoza", now)).toBe("Proposed by Carlo Mendoza · Dec 4, 2026")
    expect(officialBannerText(A.startsAt, now)).toBe("Made official for Thu, Dec 10 · 3:00 PM")
    expect(proposalChipLabel("Defense prep", A.startsAt, now)).toBe(
      "Proposed: Defense prep, Thu Dec 10, 3:00 PM",
    )
  })
})

describe("I can't attend", () => {
  const m = { startsAt: A.startsAt, cancelledAt: null }
  it("allowed before the start for Leaders and Members", () => {
    expect(noticeError({ role: "member", meeting: m, now })).toBeNull()
    expect(noticeError({ role: "leader", meeting: m, now })).toBeNull()
  })
  it("not for Advisers, cancelled meetings, or from the start on", () => {
    expect(noticeError({ role: "adviser", meeting: m, now })).toBe(NOTICE_ADVISER)
    expect(noticeError({ role: "member", meeting: { ...m, cancelledAt: now }, now })).toBe(
      CANCELLED_ERROR,
    )
    expect(noticeError({ role: "member", meeting: m, now: A.startsAt })).toBe(NOTICE_CLOSED)
  })
  it("reason: required, ≤ 200, trimmed, no control characters", () => {
    expect(checkReason("  Family emergency \n")).toEqual({ ok: true, reason: "Family emergency" })
    expect(checkReason("Line one\nline two")).toEqual({ ok: true, reason: "Line one line two" })
    expect(checkReason("   ")).toEqual({ ok: false, error: REASON_REQUIRED })
    expect(checkReason("x".repeat(MAX_REASON)).ok).toBe(true)
    expect(checkReason("x".repeat(MAX_REASON + 1))).toEqual({ ok: false, error: REASON_TOO_LONG })
    expect(checkReason("bad\u0007bell")).toEqual({ ok: false, error: REASON_INVALID })
  })
})

describe("home: proposals to answer", () => {
  const list = [
    { id: "p1", title: "Defense prep", meetingId: null, withdrawnAt: null, options: [A, B, PAST] },
    { id: "p2", title: "Old", meetingId: null, withdrawnAt: null, options: [PAST] },
    { id: "p3", title: "Done", meetingId: "m", withdrawnAt: null, options: [A] },
  ]
  it("open proposals with an unanswered future option, one per proposal", () => {
    expect(proposalsToAnswer(list, answers, "ben", now)).toEqual([
      { id: "p1", title: "Defense prep", options: [A, B] },
    ])
  })
  it("nothing once every future option is answered (past ones don't count)", () => {
    expect(proposalsToAnswer(list, answers, "carlo", now)).toEqual([])
  })
})

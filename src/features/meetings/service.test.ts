import { describe, expect, it } from "vitest"
import { manilaDateTime } from "@/lib/format"
import {
  actionItemToTask,
  ALREADY_A_TASK,
  attendanceCount,
  attendancePeople,
  attendanceRates,
  canCorrectAttendance,
  checkInLine,
  checkInStatus,
  checkMeetingLink,
  checkedInToast,
  defaultTimes,
  duplicateTimes,
  END_BEFORE_START,
  isCheckInOpen,
  LINK_ERROR,
  type Membership,
  meetingPhase,
  meetingShortWhen,
  meetingTimes,
  meetingWhen,
  PICK_ACTIVE_MEMBER,
  rateText,
  shownStatus,
  splitMeetings,
  TOO_LONG,
} from "./service"

const at = (day: string, time: string) => manilaDateTime(day, time)
// Thu, Nov 26, 2026 · 4:00 – 5:00 PM Manila
const m = { startsAt: at("2026-11-26", "16:00"), endsAt: at("2026-11-26", "17:00") }

describe("meeting times", () => {
  it("builds Manila instants", () => {
    const r = meetingTimes("2026-11-26", "16:00", "17:00")
    expect(r).toEqual({ ok: true, startsAt: m.startsAt, endsAt: m.endsAt })
  })
  it("refuses equal times and missing date", () => {
    expect(meetingTimes("2026-11-26", "16:00", "16:00")).toMatchObject({ error: END_BEFORE_START })
    expect(meetingTimes("", "16:00", "17:00")).toMatchObject({ error: "Pick a date." })
  })
  it("crosses midnight when within 8 hours", () => {
    const r = meetingTimes("2026-11-26", "22:00", "01:00")
    expect(r.ok && r.endsAt.toISOString()).toBe(at("2026-11-27", "01:00").toISOString())
  })
  it("an earlier end beyond 8 hours is an end-before-start error", () => {
    expect(meetingTimes("2026-11-26", "16:00", "15:00")).toMatchObject({ error: END_BEFORE_START })
  })
  it("caps at 8 hours", () => {
    expect(meetingTimes("2026-11-26", "08:00", "16:00").ok).toBe(true)
    expect(meetingTimes("2026-11-26", "08:00", "16:01")).toMatchObject({ error: TOO_LONG })
  })
  it("links: blank is fine, https only", () => {
    expect(checkMeetingLink("  ")).toEqual({ ok: true, url: null })
    expect(checkMeetingLink("https://meet.google.com/abc-defg-hij")).toMatchObject({ ok: true })
    expect(checkMeetingLink("http://zoom.us/j/1")).toEqual({ ok: false, error: LINK_ERROR })
    expect(checkMeetingLink("javascript:alert(1)")).toEqual({ ok: false, error: LINK_ERROR })
  })
  it("defaults to the next full hour for 60 minutes, and duplicates a week later", () => {
    expect(defaultTimes(at("2026-11-26", "15:20"))).toEqual({
      day: "2026-11-26",
      start: "16:00",
      end: "17:00",
    })
    expect(defaultTimes(at("2026-11-26", "23:30"))).toEqual({
      day: "2026-11-27",
      start: "00:00",
      end: "01:00",
    })
    expect(duplicateTimes(m)).toEqual({ day: "2026-12-03", start: "16:00", end: "17:00" })
  })
})

describe("check-in window and status (Manila)", () => {
  it("opens 15 minutes before and closes at the end", () => {
    expect(isCheckInOpen(m, at("2026-11-26", "15:44"))).toBe(false)
    expect(isCheckInOpen(m, at("2026-11-26", "15:45"))).toBe(true)
    expect(isCheckInOpen(m, new Date(m.endsAt.getTime() - 1))).toBe(true)
    expect(isCheckInOpen(m, m.endsAt)).toBe(false)
    expect(isCheckInOpen({ ...m, cancelledAt: new Date() }, at("2026-11-26", "16:00"))).toBe(false)
  })
  it("present until start + 10 min, then late", () => {
    expect(checkInStatus(m.startsAt, at("2026-11-26", "15:50"))).toBe("present")
    expect(checkInStatus(m.startsAt, at("2026-11-26", "16:10"))).toBe("present")
    expect(checkInStatus(m.startsAt, new Date(at("2026-11-26", "16:10").getTime() + 1000))).toBe(
      "late",
    )
  })
  it("absent is computed after the end; excused overrides", () => {
    expect(shownStatus(null, m, at("2026-11-26", "16:30"))).toBe("pending")
    expect(shownStatus(null, m, m.endsAt)).toBe("absent")
    expect(shownStatus({ status: "excused" }, m, m.endsAt)).toBe("excused")
    expect(shownStatus(null, { ...m, cancelledAt: new Date() }, m.endsAt)).toBe("pending")
  })
  it("phases", () => {
    expect(meetingPhase(m, at("2026-11-26", "15:59"))).toBe("upcoming")
    expect(meetingPhase(m, m.startsAt)).toBe("now")
    expect(meetingPhase(m, m.endsAt)).toBe("past")
    expect(meetingPhase({ ...m, cancelledAt: new Date() }, m.startsAt)).toBe("cancelled")
  })
  it("Leaders correct only after the start", () => {
    expect(canCorrectAttendance(m, at("2026-11-26", "15:59"))).toBe(false)
    expect(canCorrectAttendance(m, m.startsAt)).toBe(true)
  })
  it("check-in line per case", () => {
    expect(checkInLine(m, null, at("2026-11-26", "15:00"), true)).toEqual({
      kind: "opens",
      text: "Check-in opens at 3:45 PM",
    })
    expect(checkInLine(m, null, at("2026-11-25", "15:00"), true)).toEqual({
      kind: "opens",
      text: "Check-in opens Thu, Nov 26 at 3:45 PM",
    })
    expect(checkInLine(m, null, at("2026-11-26", "16:03"), true)).toEqual({ kind: "button" })
    expect(
      checkInLine(m, { status: "present", checkedInAt: at("2026-11-26", "16:03") }, m.endsAt, true),
    ).toEqual({ kind: "checkedIn", text: "You checked in at 4:03 PM" })
    expect(checkInLine(m, null, m.endsAt, true)).toEqual({ kind: "status", status: "absent" })
    expect(checkInLine({ ...m, cancelledAt: new Date() }, null, m.startsAt, true)).toEqual({
      kind: "none",
    })
    // Excused by a Leader before the end: shows the status, no button.
    expect(checkInLine(m, { status: "excused", checkedInAt: null }, m.startsAt, true)).toEqual({
      kind: "status",
      status: "excused",
    })
  })
  it("toasts", () => {
    expect(checkedInToast("present", at("2026-11-26", "16:03"))).toBe("Checked in at 4:03 PM")
    expect(checkedInToast("late", at("2026-11-26", "16:14"))).toBe(
      "Checked in at 4:14 PM — marked Late",
    )
  })
})

describe("text", () => {
  const now = at("2026-11-23", "09:00")
  it("when", () => {
    expect(meetingWhen(m, now)).toBe("Thu, Nov 26 · 4:00 – 5:00 PM")
    expect(
      meetingWhen({ startsAt: at("2026-11-26", "11:00"), endsAt: at("2026-11-26", "13:00") }, now),
    ).toBe("Thu, Nov 26 · 11:00 AM – 1:00 PM")
    expect(meetingShortWhen(m.startsAt, now)).toBe("Thu 4:00 PM")
    expect(meetingShortWhen(m.startsAt, at("2026-11-26", "08:00"))).toBe("Today 4:00 PM")
  })
  it("splits upcoming (soonest first) and past (newest first)", () => {
    const a = { id: "a", ...m }
    const b = { id: "b", startsAt: at("2026-11-20", "16:00"), endsAt: at("2026-11-20", "17:00") }
    const c = { id: "c", startsAt: at("2026-11-19", "16:00"), endsAt: at("2026-11-19", "17:00") }
    const d = { id: "d", startsAt: at("2026-11-30", "16:00"), endsAt: at("2026-11-30", "17:00") }
    const s = splitMeetings([c, d, a, b], now)
    expect(s.upcoming.map((x) => x.id)).toEqual(["a", "d"])
    expect(s.past.map((x) => x.id)).toEqual(["b", "c"])
  })
})

const ms = (
  userId: string,
  role: Membership["role"],
  joined: string,
  removed: string | null = null,
): Membership => ({
  userId,
  role,
  joinedAt: at(joined, "00:00"),
  removedAt: removed ? at(removed, "00:00") : null,
})

describe("attendance list and count", () => {
  const members = [
    ms("carlo", "leader", "2026-09-01"),
    ms("ana", "member", "2026-09-01"),
    ms("ben", "member", "2026-09-01"),
    ms("cruz", "adviser", "2026-09-01"),
    ms("paolo", "member", "2026-09-01", "2026-11-01"),
    ms("late-joiner", "member", "2026-11-27"),
  ]
  it("past: Leaders/Members active then; removed ones only with a row; advisers separately", () => {
    const rows = [
      { userId: "ana", status: "present" as const },
      { userId: "ben", status: "late" as const },
      { userId: "cruz", status: "present" as const },
      { userId: "deleted", status: "present" as const },
    ]
    const p = attendancePeople(m, members, rows, at("2026-11-28", "00:00"))
    expect(p.main.map((x) => x.userId).sort()).toEqual(["ana", "ben", "carlo", "deleted"])
    expect(p.advisers.map((x) => x.userId)).toEqual(["cruz"])
    expect(attendanceCount(p.main, rows)).toEqual({ attended: 3, total: 4 })
  })
  it("upcoming: active members now", () => {
    const p = attendancePeople(m, members, [], at("2026-11-23", "00:00"))
    expect(p.main.map((x) => x.userId).sort()).toEqual(["ana", "ben", "carlo", "late-joiner"])
    expect(p.advisers).toEqual([])
  })
})

describe("attendance rates", () => {
  const meetings = [
    { id: "m1", startsAt: at("2026-10-01", "16:00"), endsAt: at("2026-10-01", "17:00") },
    { id: "m2", startsAt: at("2026-11-05", "16:00"), endsAt: at("2026-11-05", "17:00") },
    { id: "m3", ...m }, // not over yet at `to`
    {
      id: "m4",
      startsAt: at("2026-11-10", "16:00"),
      endsAt: at("2026-11-10", "17:00"),
      cancelledAt: new Date(),
    },
    {
      id: "m5",
      startsAt: at("2026-11-12", "16:00"),
      endsAt: at("2026-11-12", "17:00"),
      archivedAt: new Date(),
    },
  ]
  const members = [
    ms("ana", "member", "2026-09-01"),
    ms("cruz", "adviser", "2026-09-01"),
    ms("paolo", "member", "2026-09-01", "2026-10-15"),
    ms("ben", "member", "2026-09-01"),
  ]
  const rows = [
    { meetingId: "m1", userId: "ana", status: "present" as const },
    { meetingId: "m2", userId: "ana", status: "late" as const },
    { meetingId: "m1", userId: "cruz", status: "present" as const },
    { meetingId: "m1", userId: "paolo", status: "present" as const },
    { meetingId: "m2", userId: "ben", status: "excused" as const },
    { meetingId: "m4", userId: "ben", status: "present" as const },
  ]
  const to = at("2026-11-26", "16:30")
  it("counts held meetings while a Leader/Member; excludes advisers, cancelled, archived, unfinished", () => {
    const r = attendanceRates(meetings, members, rows, { from: null, to })
    expect(r.get("ana")).toEqual({ attended: 2, held: 2 })
    expect(r.get("cruz")).toEqual({ attended: 0, held: 0 })
    expect(r.get("paolo")).toEqual({ attended: 1, held: 1 }) // removed before m2
    expect(r.get("ben")).toEqual({ attended: 0, held: 1 }) // m2 excused, m4 cancelled
  })
  it("respects the range start", () => {
    const r = attendanceRates(meetings, members, rows, { from: at("2026-11-01", "00:00"), to })
    expect(r.get("ana")).toEqual({ attended: 1, held: 1 })
    expect(r.get("paolo")).toEqual({ attended: 0, held: 0 })
  })
  it("text", () => {
    expect(rateText({ attended: 5, held: 6 })).toBe("5/6")
    expect(rateText({ attended: 0, held: 0 })).toBe("—")
    expect(rateText(undefined)).toBe("—")
  })
})

describe("action item → task", () => {
  const meeting = { title: "Chapter 3 planning", startsAt: m.startsAt }
  const now = at("2026-11-26", "18:00")
  const item = {
    id: "i1",
    text: "Draft survey questions",
    assigneeId: "ana",
    dueDate: "2026-11-30",
    taskId: null,
  }
  it("carries title, assignee and due date", () => {
    expect(actionItemToTask(item, meeting, new Set(["ana"]), now)).toEqual({
      ok: true,
      input: {
        title: "Draft survey questions",
        assigneeId: "ana",
        dueDate: "2026-11-30",
        description: "From the meeting “Chapter 3 planning” on Nov 26.",
      },
    })
  })
  it("refuses an inactive assignee and converted items", () => {
    expect(actionItemToTask(item, meeting, new Set(), now)).toEqual({
      ok: false,
      error: PICK_ACTIVE_MEMBER,
    })
    expect(actionItemToTask({ ...item, taskId: "t1" }, meeting, new Set(["ana"]), now)).toEqual({
      ok: false,
      error: ALREADY_A_TASK,
    })
  })
  it("no assignee is fine", () => {
    expect(actionItemToTask({ ...item, assigneeId: null }, meeting, new Set(), now).ok).toBe(true)
  })
})

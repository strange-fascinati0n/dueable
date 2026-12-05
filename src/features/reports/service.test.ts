import { describe, expect, it } from "vitest"
import { contribution, type InsightData, rangeStart } from "@/features/insights/service"
import { manilaDateTime } from "@/lib/format"
import {
  meetingsHeldText,
  checkRange,
  countsText,
  defaultTitle,
  deliverableCounts,
  END_BEFORE_START,
  figuresAsOf,
  generatedRange,
  generatedTitle,
  listView,
  matchQuickPick,
  memberRows,
  noActivity,
  parseViewParams,
  peerAverage,
  quickRange,
  RANGE_TOO_LONG,
  rangeText,
  reportControls,
  reportDeliverables,
  reviewState,
  summarize,
  summaryNote,
  type DeliverableInput,
  type ReportPerson,
} from "./service"

const NOW = manilaDateTime("2026-11-22", "15:40") // Sunday
const at = (day: string, time = "12:00") => manilaDateTime(day, time)

describe("quick-pick ranges (Manila, Mon–Sun weeks)", () => {
  it("this/last week and month on Sunday Nov 22", () => {
    expect(quickRange("this_week", NOW)).toEqual({ from: "2026-11-16", to: "2026-11-22" })
    expect(quickRange("last_week", NOW)).toEqual({ from: "2026-11-09", to: "2026-11-15" })
    expect(quickRange("this_month", NOW)).toEqual({ from: "2026-11-01", to: "2026-11-30" })
    expect(quickRange("last_month", NOW)).toEqual({ from: "2026-10-01", to: "2026-10-31" })
  })
  it("week flips at Monday 00:00 Manila, not UTC", () => {
    expect(quickRange("this_week", at("2026-11-22", "23:59")).from).toBe("2026-11-16")
    expect(quickRange("this_week", at("2026-11-23", "00:00"))).toEqual({
      from: "2026-11-23",
      to: "2026-11-29",
    })
    // Monday 07:59 Manila is still Sunday in UTC.
    expect(quickRange("last_week", at("2026-11-23", "07:59"))).toEqual({
      from: "2026-11-16",
      to: "2026-11-22",
    })
  })
  it("January's last month is December of the previous year", () => {
    expect(quickRange("last_month", at("2027-01-10"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
    })
  })
  it("February in leap year 2028 has 29 days", () => {
    expect(quickRange("this_month", at("2028-02-15"))).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    })
    expect(quickRange("last_month", at("2028-03-05")).to).toBe("2028-02-29")
  })
  it("matches a range back to its quick pick", () => {
    expect(matchQuickPick({ from: "2026-10-01", to: "2026-10-31" }, NOW)).toBe("last_month")
    expect(matchQuickPick({ from: "2026-10-02", to: "2026-10-31" }, NOW)).toBeNull()
  })
})

describe("range validation", () => {
  it("end ≥ start, at most 366 days", () => {
    expect(checkRange("2026-10-01", "2026-10-01")).toBeNull()
    expect(checkRange("2026-10-02", "2026-10-01")).toBe(END_BEFORE_START)
    expect(checkRange("2026-01-01", "2027-01-01")).toBeNull() // 366 days
    expect(checkRange("2026-01-01", "2027-01-02")).toBe(RANGE_TOO_LONG)
    expect(checkRange("2026-02-30", "2026-03-01")).not.toBeNull()
  })
  it("bad view params fall back to this month, Adviser", () => {
    expect(parseViewParams({ from: "x", to: "2026-10-01", template: "nope" }, NOW)).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      template: "adviser",
    })
    expect(
      parseViewParams({ from: "2026-10-01", to: "2026-10-31", template: "funder" }, NOW),
    ).toEqual({ from: "2026-10-01", to: "2026-10-31", template: "funder" })
  })
})

describe("titles and labels", () => {
  it("default titles", () => {
    expect(defaultTitle({ from: "2026-10-01", to: "2026-10-31" }, NOW)).toBe(
      "October progress report",
    )
    expect(defaultTitle({ from: "2025-10-01", to: "2025-10-31" }, NOW)).toBe(
      "October 2025 progress report",
    )
    expect(defaultTitle({ from: "2026-11-16", to: "2026-11-22" }, NOW)).toBe(
      "Progress report, Nov 16 – 22",
    )
    expect(defaultTitle({ from: "2026-10-28", to: "2026-11-03" }, NOW)).toBe(
      "Progress report, Oct 28 – Nov 3",
    )
    expect(defaultTitle({ from: "2025-12-29", to: "2026-01-04" }, NOW)).toBe(
      "Progress report, Dec 29, 2025 – Jan 4, 2026",
    )
  })
  it("range text and figures time", () => {
    expect(rangeText({ from: "2026-10-01", to: "2026-10-31" })).toBe("Oct 1 – Oct 31, 2026")
    expect(rangeText({ from: "2025-12-29", to: "2026-01-04" })).toBe("Dec 29, 2025 – Jan 4, 2026")
    expect(figuresAsOf(NOW)).toBe("Figures as of Nov 22, 2026, 3:40 PM")
  })
})

describe("summary math", () => {
  const OCT = { from: "2026-10-01", to: "2026-10-31" }
  const created = at("2026-09-01")
  const tasks = [
    // done in range, due in range, finished at 23:59 Manila on its due day → on time
    {
      assigneeId: "a",
      status: "done" as const,
      dueDate: "2026-10-10",
      completedAt: at("2026-10-10", "23:59"),
      createdAt: created,
    },
    // done in range at 00:00 the day after its due day → late
    {
      assigneeId: "a",
      status: "done" as const,
      dueDate: "2026-10-10",
      completedAt: at("2026-10-11", "00:00"),
      createdAt: created,
    },
    // due in range, finished after the range (Nov 2) → late, and overdue at range end
    {
      assigneeId: "b",
      status: "done" as const,
      dueDate: "2026-10-20",
      completedAt: at("2026-11-02"),
      createdAt: created,
    },
    // still open, due Oct 31 → overdue at range end (Nov 1 > Oct 31)
    {
      assigneeId: "b",
      status: "todo" as const,
      dueDate: "2026-10-31",
      completedAt: null,
      createdAt: created,
    },
    // created after the range → not open at range end
    {
      assigneeId: "b",
      status: "todo" as const,
      dueDate: "2026-10-15",
      completedAt: null,
      createdAt: at("2026-11-05"),
    },
    // done before the range
    {
      assigneeId: "a",
      status: "done" as const,
      dueDate: null,
      completedAt: at("2026-09-30", "23:59"),
      createdAt: created,
    },
  ]
  const phases = [
    { name: "Proposal", startDate: "2026-09-01", endDate: "2026-10-05" },
    { name: "Data gathering", startDate: "2026-10-06", endDate: "2026-12-15" },
    { name: "Defense", startDate: "2027-01-10", endDate: "2027-01-20" },
  ]
  const milestones = [
    { name: "Proposal defense", date: "2026-10-02" },
    { name: "Ch. 3", date: "2026-11-30" },
    { name: "Ch. 4", date: "2026-12-10" },
    { name: "Final defense", date: "2027-01-20" },
    { name: "Hard-bound copy", date: "2027-02-01" },
  ]
  const s = summarize({ tasks, phases, milestones }, OCT, NOW)

  it("completed in range uses Manila days", () => {
    expect(s.doneInRange).toBe(2)
  })
  it("due in range and finished on time (23:59 Manila edge)", () => {
    expect(s.dueInRange).toBe(5)
    expect(s.dueOnTime).toBe(1)
  })
  it("overall completion now", () => {
    expect(s.completion).toBe(67) // 4 of 6
    expect([s.doneNow, s.totalNow]).toEqual([4, 6])
  })
  it("overdue at range end", () => {
    expect(s.overdueAtEnd).toBe(2)
  })
  it("ranges that reach today use live overdue numbers", () => {
    const now = summarize(
      { tasks, phases: [], milestones: [] },
      { from: "2026-11-01", to: "2026-11-30" },
      NOW,
    )
    expect(now.overdueAtEnd).toBe(2) // open, due Oct 31 and Oct 15
  })
  it("phases active during the range, with today's status", () => {
    expect(s.phases.map((p) => [p.name, p.status])).toEqual([
      ["Proposal", "done"],
      ["Data gathering", "active"],
    ])
  })
  it("milestones in range and the next 3", () => {
    expect(s.milestones).toEqual([{ name: "Proposal defense", date: "2026-10-02", hit: true }])
    expect(s.nextMilestones.map((m) => [m.name, m.hit])).toEqual([
      ["Ch. 3", false],
      ["Ch. 4", false],
      ["Final defense", false],
    ])
  })
  it("no activity", () => {
    const empty = summarize({ tasks: [], phases: [], milestones: [] }, OCT, NOW)
    expect(noActivity(empty, 0)).toBe(true)
    expect(noActivity(empty, 1)).toBe(false)
    expect(noActivity(s, 0)).toBe(false)
  })
})

describe("deliverables", () => {
  const due = at("2026-10-15", "23:59")
  const d: DeliverableInput = {
    id: "d1",
    title: "Chapter 2",
    dueAt: due,
    people: [
      {
        userId: "a",
        name: "Ana",
        former: false,
        status: "approved",
        firstAt: at("2026-10-14"),
        review: { decision: "approved", at: at("2026-10-16") },
      },
      {
        userId: "b",
        name: "Ben",
        former: false,
        status: "needs_revision",
        firstAt: at("2026-10-16"),
        review: { decision: "needs_revision", at: at("2026-10-17") },
      },
      { userId: "c", name: "Carlo", former: false, status: "overdue", firstAt: null, review: null },
      {
        userId: "p",
        name: "Deleted user",
        former: true,
        status: "submitted",
        firstAt: at("2026-10-15", "23:59"),
        review: null,
      },
    ],
  }
  it("counts per status (first version decides late)", () => {
    const c = deliverableCounts(d, NOW)
    expect(c).toEqual({
      onTime: 2,
      late: 1,
      missing: 1,
      approved: 1,
      needsRevision: 1,
      notDueYet: 0,
    })
    expect(countsText(c)).toBe("On time 2 · Late 1 · Missing 1 · Approved 1 · Needs revision 1")
  })
  it("not due yet only shows when > 0", () => {
    const future = {
      ...d,
      dueAt: at("2026-11-30"),
      people: [{ ...d.people[2], status: "not_submitted" as const }],
    }
    expect(countsText(deliverableCounts(future, NOW))).toBe(
      "On time 0 · Late 0 · Missing 0 · Approved 0 · Needs revision 0 · Not due yet 1",
    )
  })
  it("Adviser shows per-member rows; Funder never carries names", () => {
    const [adviser] = reportDeliverables([d], "adviser", NOW)
    expect(adviser.rows.map((r) => r.name)).toEqual(["Ana", "Ben", "Carlo", "Deleted user"])
    expect(adviser.rows[1]).toMatchObject({
      statusText: "Needs revision",
      late: true,
      reviewText: "Needs revision Oct 17",
    })
    const [funder] = reportDeliverables([d], "funder", NOW)
    expect(funder.rows).toEqual([])
    expect(funder.counts).toEqual(adviser.counts)
  })
})

describe("per-member contribution and peer averages", () => {
  const people: ReportPerson[] = [
    { userId: "a", name: "Ana", role: "member", active: true },
    { userId: "c", name: "Carlo", role: "leader", active: true },
    { userId: "x", name: "Prof. Cruz", role: "adviser", active: true },
    { userId: "p", name: "Paolo", role: "member", active: false },
    { userId: "q", name: "Deleted user", role: "member", active: false },
  ]
  const data: InsightData = {
    tasks: [
      {
        assigneeId: "a",
        status: "done",
        dueDate: "2026-10-10",
        completedAt: at("2026-10-09"),
        createdAt: at("2026-09-01"),
      },
      {
        assigneeId: "p",
        status: "done",
        dueDate: null,
        completedAt: at("2026-10-20"),
        createdAt: at("2026-09-01"),
      },
      {
        assigneeId: "q",
        status: "done",
        dueDate: null,
        completedAt: at("2026-08-20"),
        createdAt: at("2026-08-01"),
      },
    ],
    deliverables: [],
    submissions: [],
    comments: [],
  }
  const OCT = { from: "2026-10-01", to: "2026-10-31" }
  it("active Leaders/Members always, former only with work in range, no Advisers", () => {
    const rows = memberRows(people, data, [], OCT, "adviser", NOW)
    expect(rows.map((r) => [r.name, r.former, r.done])).toEqual([
      ["Ana", false, 1],
      ["Carlo", false, 0],
      ["Paolo", true, 1],
    ])
  })
  it("peer average only from the scores given (rounds closed in range)", () => {
    const rows = memberRows(
      people,
      data,
      [
        { rateeId: "a", score: 5 },
        { rateeId: "a", score: 4 },
        { rateeId: "a", score: 4 },
      ],
      OCT,
      "adviser",
      NOW,
    )
    expect(rows.find((r) => r.userId === "a")?.peer).toBe("4.3")
    expect(rows.find((r) => r.userId === "c")?.peer).toBeNull()
    expect(peerAverage([])).toBeNull()
    expect(peerAverage([4])).toBe("4.0")
  })
  it("meetings column: attended/held for the range, '—' when none held", () => {
    const rates = new Map([["a", { attended: 2, held: 3 }]])
    const rows = memberRows(people, data, [], OCT, "adviser", NOW, rates)
    expect(rows.find((r) => r.userId === "a")?.meetings).toBe("2/3")
    expect(rows.find((r) => r.userId === "c")?.meetings).toBe("—")
    expect(meetingsHeldText(1)).toBe("1 meeting held in this period")
    expect(meetingsHeldText(4)).toBe("4 meetings held in this period")
  })
  it("Funder template has no per-member rows", () => {
    expect(memberRows(people, data, [{ rateeId: "a", score: 5 }], OCT, "funder", NOW)).toEqual([])
  })
})

describe("Insights ranges unchanged by the { from, to } refactor", () => {
  const data: InsightData = {
    tasks: [
      { assigneeId: "a", status: "done", dueDate: "2026-11-20", completedAt: at("2026-11-21") },
      { assigneeId: "a", status: "done", dueDate: "2026-11-01", completedAt: at("2026-10-30") },
      { assigneeId: "a", status: "todo", dueDate: "2026-11-01", completedAt: null },
      { assigneeId: "a", status: "for_review", dueDate: null, completedAt: null },
    ],
    deliverables: [
      { id: "d1", dueAt: at("2026-11-10"), assignees: ["a"] },
      { id: "d2", dueAt: at("2026-10-01"), assignees: ["a"] },
    ],
    submissions: [
      { deliverableId: "d2", submitterId: "a", firstAt: at("2026-10-02"), status: "approved" },
    ],
    comments: [
      { authorId: "a", createdAt: at("2026-11-21") },
      { authorId: "a", createdAt: at("2026-09-01") },
    ],
  }
  for (const range of ["7d", "30d", "all"] as const) {
    it(`${range}: same numbers with and without the new options`, () => {
      const from = rangeStart(range, NOW)
      const before = contribution("a", data, { from, now: NOW })
      expect(contribution("a", data, { from, now: NOW, to: null, atEnd: null })).toEqual(before)
    })
  }
})

describe("which controls show", () => {
  it("toolbar per role, archived and saved/unsaved", () => {
    expect(reportControls("leader", false, true)).toEqual({
      print: true,
      edit: true,
      archive: true,
      saveAs: false,
      showEmptyNotes: true,
    })
    expect(reportControls("leader", false, false)).toMatchObject({
      edit: false,
      archive: false,
      saveAs: true,
    })
    expect(reportControls("leader", true, true)).toEqual({
      print: true,
      edit: false,
      archive: false,
      saveAs: false,
      showEmptyNotes: false,
    })
    expect(reportControls("adviser", false, true)).toEqual({
      print: true,
      edit: false,
      archive: false,
      saveAs: false,
      showEmptyNotes: false,
    })
    expect(reportControls("member", false, true).print).toBe(false)
  })
  it("list page per role and project state", () => {
    expect(
      listView({ role: "leader", archived: false, emptyProject: false, savedCount: 0 }),
    ).toEqual({ newButton: true, quick: true, emptyText: "No saved reports yet." })
    expect(
      listView({ role: "adviser", archived: false, emptyProject: false, savedCount: 0 }).emptyText,
    ).toBe("No saved reports yet. Run a quick report below.")
    expect(
      listView({ role: "leader", archived: true, emptyProject: false, savedCount: 2 }),
    ).toEqual({ newButton: false, quick: true, emptyText: null })
    expect(
      listView({ role: "leader", archived: false, emptyProject: true, savedCount: 0 }),
    ).toEqual({
      newButton: false,
      quick: false,
      emptyText: "Reports need tasks or deliverables first.",
    })
  })
})

describe("one-click progress report", () => {
  it("this week so far: Monday → today (Manila)", () => {
    // Saturday Dec 5, 2026
    expect(generatedRange(manilaDateTime("2026-12-05", "09:00"))).toEqual({
      from: "2026-11-30",
      to: "2026-12-05",
    })
    // Sunday 11:59 PM is still this week
    expect(generatedRange(manilaDateTime("2026-12-06", "23:59"))).toEqual({
      from: "2026-11-30",
      to: "2026-12-06",
    })
  })

  it("on a Monday: last full week, from Manila midnight", () => {
    expect(generatedRange(manilaDateTime("2026-12-07", "00:00"))).toEqual({
      from: "2026-11-30",
      to: "2026-12-06",
    })
    // Monday 7:30 AM Manila is still Sunday in UTC; Manila wins.
    expect(generatedRange(new Date("2026-12-06T23:30:00Z"))).toEqual({
      from: "2026-11-30",
      to: "2026-12-06",
    })
    // Tuesday: Mon–Tue of this week
    expect(generatedRange(manilaDateTime("2026-12-08", "10:00"))).toEqual({
      from: "2026-12-07",
      to: "2026-12-08",
    })
  })

  it("titles", () => {
    expect(generatedTitle({ from: "2026-12-01", to: "2026-12-06" })).toBe(
      "Progress report · Dec 1–6, 2026",
    )
    expect(generatedTitle({ from: "2026-11-30", to: "2026-12-05" })).toBe(
      "Progress report · Nov 30 – Dec 5, 2026",
    )
    expect(generatedTitle({ from: "2026-12-28", to: "2027-01-03" })).toBe(
      "Progress report · Dec 28, 2026 – Jan 3, 2027",
    )
  })

  it("review state: saved or marked by a Leader = reviewed", () => {
    const base = { summary: "Overview", summaryAiAssisted: true, summaryById: null }
    expect(reviewState(base)).toBe("ai_unreviewed")
    expect(reviewState({ ...base, summaryAiAssisted: false })).toBe("basic_unreviewed")
    expect(reviewState({ ...base, summaryById: "carlo" })).toBe("reviewed")
    expect(reviewState({ ...base, summary: " " })).toBe("none")
    expect(reviewState({ ...base, summary: null })).toBe("none")
    expect(summaryNote("ai_unreviewed")).toBe("Summary drafted with AI, not reviewed yet")
    expect(summaryNote("reviewed")).toBeNull()
  })
})

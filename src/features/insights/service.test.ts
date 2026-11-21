import { describe, expect, it } from "vitest"
import { manilaDateTime } from "@/lib/format"
import {
  type Contribution,
  contribution,
  finishedOnTime,
  hasWork,
  type InsightData,
  isEmptyProject,
  onTimeText,
  onTimeTitle,
  parseRange,
  rangeStart,
  segmentWidths,
  sortRows,
  subsText,
  subsTitle,
  workloadBars,
} from "./service"

const NOW = manilaDateTime("2026-11-21", "10:00")
const A = "a"
const B = "b"
const empty: InsightData = { tasks: [], deliverables: [], submissions: [], comments: [] }

describe("ranges", () => {
  it("parses ?range and defaults to all", () => {
    expect(parseRange("7d")).toBe("7d")
    expect(parseRange("30d")).toBe("30d")
    expect(parseRange("x")).toBe("all")
    expect(parseRange(undefined)).toBe("all")
  })
  it("starts at Manila midnight", () => {
    expect(rangeStart("all", NOW)).toBeNull()
    expect(rangeStart("7d", NOW)?.toISOString()).toBe("2026-11-14T16:00:00.000Z") // Nov 15 00:00 Manila
    expect(rangeStart("30d", NOW)?.toISOString()).toBe("2026-10-22T16:00:00.000Z") // Oct 23 00:00 Manila
  })
})

describe("on-time tasks (Manila day boundary)", () => {
  it("23:59 Manila on the due day is on time; 00:01 next day is late", () => {
    expect(finishedOnTime("2026-11-20", manilaDateTime("2026-11-20", "23:59"))).toBe(true)
    expect(finishedOnTime("2026-11-20", manilaDateTime("2026-11-21", "00:01"))).toBe(false)
  })
})

describe("contribution", () => {
  const data: InsightData = {
    tasks: [
      {
        assigneeId: A,
        status: "done",
        dueDate: "2026-11-20",
        completedAt: manilaDateTime("2026-11-20", "23:59"),
      },
      {
        assigneeId: A,
        status: "done",
        dueDate: "2026-11-10",
        completedAt: manilaDateTime("2026-11-11", "00:01"),
      },
      {
        assigneeId: A,
        status: "done",
        dueDate: null,
        completedAt: manilaDateTime("2026-10-01", "09:00"),
      },
      { assigneeId: A, status: "todo", dueDate: "2026-11-19", completedAt: null },
      { assigneeId: A, status: "in_progress", dueDate: "2026-11-21", completedAt: null },
      { assigneeId: A, status: "for_review", dueDate: null, completedAt: null },
      { assigneeId: B, status: "todo", dueDate: null, completedAt: null },
      { assigneeId: null, status: "todo", dueDate: null, completedAt: null },
    ],
    deliverables: [
      { id: "d1", dueAt: manilaDateTime("2026-11-10", "23:59"), assignees: [A, B] },
      { id: "d2", dueAt: manilaDateTime("2026-11-18", "23:59"), assignees: [A, B] },
      { id: "d3", dueAt: manilaDateTime("2026-11-30", "23:59"), assignees: [A, B] },
      { id: "d4", dueAt: manilaDateTime("2026-12-05", "23:59"), assignees: [A] },
    ],
    submissions: [
      // first version on time (a later version may be late: the first decides)
      {
        deliverableId: "d1",
        submitterId: A,
        firstAt: manilaDateTime("2026-11-10", "20:00"),
        status: "approved",
      },
      {
        deliverableId: "d2",
        submitterId: A,
        firstAt: manilaDateTime("2026-11-19", "08:00"),
        status: "submitted",
      },
      {
        deliverableId: "d3",
        submitterId: A,
        firstAt: manilaDateTime("2026-11-20", "08:00"),
        status: "submitted",
      },
    ],
    comments: [
      { authorId: A, createdAt: manilaDateTime("2026-11-20", "08:00") },
      { authorId: A, createdAt: manilaDateTime("2026-09-01", "08:00") },
      { authorId: B, createdAt: manilaDateTime("2026-11-20", "08:00") },
    ],
  }

  it("all time", () => {
    const c = contribution(A, data, { from: null, now: NOW })
    expect(c.assigned).toBe(6)
    expect(c.done).toBe(3)
    expect([c.onTime, c.withDue]).toEqual([1, 2]) // no-due-date task excluded from on-time %
    expect(c.open).toBe(3)
    expect(c.overdue).toBe(1) // due Nov 19, today Nov 21; due today is not overdue
    expect(c.byStatus).toEqual({ todo: 1, in_progress: 1, for_review: 1 })
    // d1 on time + approved, d2 late, d3 submitted early (counted), d4 future & unsubmitted (not counted)
    expect(c.subs).toEqual({ onTime: 2, late: 1, missing: 0, approved: 1, counted: 3 })
    expect(c.comments).toBe(2)
  })

  it("missing = assigned, deadline passed, nothing submitted", () => {
    const c = contribution(B, data, { from: null, now: NOW })
    expect(c.subs).toEqual({ onTime: 0, late: 0, missing: 2, approved: 0, counted: 2 })
  })

  it("7 days filters done by completedAt, subs by first version / deadline, comments by createdAt", () => {
    const from = rangeStart("7d", NOW)
    const c = contribution(A, data, { from, now: NOW })
    expect(c.done).toBe(1) // Nov 20 only; Nov 11 and Oct 1 are outside
    expect([c.onTime, c.withDue]).toEqual([1, 1])
    expect(c.open).toBe(3) // open/overdue ignore the range
    expect(c.subs.counted).toBe(2) // d2 (Nov 19) + d3 (Nov 20); d1 (Nov 10) outside
    expect(c.comments).toBe(1)
    const b = contribution(B, data, { from, now: NOW })
    expect(b.subs.missing).toBe(1) // d2 deadline Nov 18 inside; d1 Nov 10 outside
  })

  it("zero state, former-member work and empty project", () => {
    const c = contribution("nobody", data, { from: null, now: NOW })
    expect(c.assigned).toBe(0)
    expect(hasWork(c)).toBe(false)
    expect(hasWork(contribution(A, data, { from: null, now: NOW }))).toBe(true)
    expect(contribution(A, empty, { from: null, now: NOW }).done).toBe(0)
    expect(isEmptyProject(0, 0)).toBe(true)
    expect(isEmptyProject(1, 0)).toBe(false)
  })

  it("text and tooltips", () => {
    const c = contribution(A, data, { from: null, now: NOW })
    expect(onTimeText(c)).toBe("1/2")
    expect(onTimeTitle(c)).toBe("1 of 2 tasks with a due date finished on time")
    expect(subsText(c)).toBe("2/3")
    expect(subsTitle(c)).toBe("2 on time, 1 late, 0 missing · 1 approved")
    const z = contribution("nobody", data, { from: null, now: NOW })
    expect(onTimeText(z)).toBe("—")
    expect(subsText(z)).toBe("—")
  })
})

describe("sorting", () => {
  const mk = (
    name: string,
    done: number,
    withDue: number,
    onTime: number,
  ): { name: string; c: Contribution } => ({
    name,
    c: {
      ...contribution("x", empty, { from: null, now: NOW }),
      done,
      withDue,
      onTime,
    },
  })
  const rows = [mk("Carlo", 6, 6, 6), mk("Ana", 9, 9, 8), mk("Ben", 2, 0, 0)]
  it("by name, by number, '—' last", () => {
    expect(sortRows(rows, "name", "asc").map((r) => r.name)).toEqual(["Ana", "Ben", "Carlo"])
    expect(sortRows(rows, "done", "desc").map((r) => r.name)).toEqual(["Ana", "Carlo", "Ben"])
    expect(sortRows(rows, "onTime", "desc").map((r) => r.name)).toEqual(["Carlo", "Ana", "Ben"])
    expect(sortRows(rows, "onTime", "asc").map((r) => r.name)).toEqual(["Ana", "Carlo", "Ben"])
  })
})

describe("workload", () => {
  const tasks = [
    { assigneeId: A, status: "todo" as const },
    { assigneeId: A, status: "in_progress" as const },
    { assigneeId: A, status: "done" as const },
    { assigneeId: null, status: "for_review" as const },
  ]
  it("stacks open tasks by status and adds Unassigned last", () => {
    const bars = workloadBars(
      [
        { id: A, name: "Ana" },
        { id: B, name: "Ben" },
      ],
      tasks,
      { unassigned: true },
    )
    expect(bars.map((b) => [b.name, b.todo, b.in_progress, b.for_review, b.total])).toEqual([
      ["Ana", 1, 1, 0, 2],
      ["Ben", 0, 0, 0, 0],
      ["Unassigned", 0, 0, 1, 1],
    ])
    expect(segmentWidths(bars[0], 2)).toEqual({ todo: 50, in_progress: 50, for_review: 0 })
  })
  it("members get no Unassigned row; none when empty", () => {
    expect(workloadBars([{ id: A, name: "Ana" }], tasks, { unassigned: false })).toHaveLength(1)
    expect(
      workloadBars([], [{ assigneeId: A, status: "todo" }], { unassigned: true }),
    ).toHaveLength(0)
  })
})

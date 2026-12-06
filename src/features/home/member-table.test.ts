import { describe, expect, it } from "vitest"
import { defaultDir, memberTable, sortMemberTable } from "./dashboard"

// Sat Dec 5, 2026, 10:00 Manila; week = Mon Nov 30 – Sun Dec 6.
const NOW = new Date("2026-12-05T02:00:00Z")

describe("memberTable", () => {
  const people = [
    { userId: "a", name: "Ana", role: "leader" as const },
    { userId: "b", name: "Ben", role: "member" as const },
    { userId: "z", name: "Prof", role: "adviser" as const },
  ]
  const tasks = [
    { status: "todo" as const, dueDate: "2026-12-01", assigneeId: "b" }, // overdue, due this week
    { status: "in_progress" as const, dueDate: "2026-12-06", assigneeId: "b" }, // due this week
    { status: "todo" as const, dueDate: "2026-12-20", assigneeId: "b" },
    {
      status: "done" as const,
      dueDate: "2026-12-02",
      assigneeId: "b",
      completedAt: new Date("2026-12-01T01:00:00Z"),
    },
    {
      status: "done" as const,
      dueDate: "2026-11-20",
      assigneeId: "a",
      completedAt: new Date("2026-11-25T01:00:00Z"),
    }, // last week
    { status: "todo" as const, dueDate: "2026-12-01", assigneeId: "b", archivedAt: new Date() },
  ]
  const rows = memberTable({
    people,
    tasks,
    risks: [
      { level: "high", assigneeId: "b" },
      { level: "medium", assigneeId: "b" },
      { level: "high", assigneeId: null },
    ],
    onTime: new Map([["b", { onTime: 2, withDue: 3 }]]),
    now: NOW,
  })
  it("one row per Leader/Member, never Advisers", () => {
    expect(rows.map((r) => r.name)).toEqual(["Ana", "Ben"])
  })
  it("counts each column", () => {
    expect(rows[1]).toEqual({
      userId: "b",
      name: "Ben",
      open: 3,
      dueWeek: 2,
      overdue: 1,
      doneWeek: 1,
      onTime: 67,
      high: 1,
    })
    expect(rows[0]).toMatchObject({ open: 0, doneWeek: 0, onTime: null, high: 0 })
  })
  it("sorts by any column; no on-time data last", () => {
    expect(sortMemberTable(rows, "open", "desc").map((r) => r.name)).toEqual(["Ben", "Ana"])
    expect(sortMemberTable(rows, "onTime", "asc").map((r) => r.name)).toEqual(["Ben", "Ana"])
    expect(sortMemberTable(rows, "name", "desc").map((r) => r.name)).toEqual(["Ben", "Ana"])
    expect(defaultDir("name")).toBe("asc")
    expect(defaultDir("overdue")).toBe("desc")
  })
})

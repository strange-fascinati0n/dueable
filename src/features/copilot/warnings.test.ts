import { describe, expect, it } from "vitest"
import { computeRisks, type RiskPerson, type RiskTask } from "./risk"
import {
  emptyWarningsText,
  lastCheckedLine,
  NO_RISKS,
  NO_RISKS_MINE,
  panelTagText,
  reasonLine,
  taskRiskMap,
  taskTag,
  warningRows,
} from "./warnings"

const today = "2026-11-24" // Tuesday
const people: RiskPerson[] = [
  { userId: "carlo", name: "Carlo", role: "leader", active: true, onTimeMonth: 2 },
  { userId: "ana", name: "Ana", role: "member", active: true, onTimeMonth: 5 },
  { userId: "benz", name: "Benz", role: "member", active: true, onTimeMonth: 1 },
]

let n = 0
function t(p: Partial<RiskTask>): RiskTask {
  n++
  return {
    id: `t${n}`,
    number: n,
    title: `Task ${n}`,
    status: "in_progress",
    dueDate: null,
    assigneeId: "carlo",
    ...p,
  }
}
const risks = (tasks: RiskTask[]) =>
  computeRisks({ tasks, deliverables: [], people, phases: [], today })

const leader = { id: "carlo", role: "leader" as const }
const adviser = { id: "cruz", role: "adviser" as const }
const ana = { id: "ana", role: "member" as const }

describe("Early warnings card rows", () => {
  it("top 5: High first, then nearest due", () => {
    const r = risks([
      t({ dueDate: "2026-11-30", status: "todo", assigneeId: "ana" }), // medium, 6 days
      t({ dueDate: "2026-11-28", status: "todo", assigneeId: "ana" }), // medium, 4 days
      t({ dueDate: "2026-11-26", status: "todo", assigneeId: "benz" }), // high, 2 days
      t({ dueDate: "2026-11-20", assigneeId: "benz" }), // high, overdue
      t({ dueDate: "2026-11-29", status: "todo", assigneeId: "carlo" }), // medium
      t({ dueDate: "2026-12-01", status: "todo", assigneeId: "carlo" }), // medium, 7 days
    ])
    const { rows, total } = warningRows(r, leader)
    expect(total).toBe(6)
    expect(rows).toHaveLength(5)
    expect(rows.map((x) => [x.level, x.dueDate])).toEqual([
      ["high", "2026-11-20"],
      ["high", "2026-11-26"],
      ["medium", "2026-11-28"],
      ["medium", "2026-11-29"],
      ["medium", "2026-11-30"],
    ])
  })

  it("Members get only their own tasks; Advisers see everything", () => {
    const r = risks([
      t({ dueDate: "2026-11-26", status: "todo", assigneeId: "benz" }),
      t({ dueDate: "2026-11-27", status: "todo", assigneeId: "ana" }),
    ])
    expect(warningRows(r, ana).rows.map((x) => x.assigneeId)).toEqual(["ana"])
    expect(warningRows(r, adviser).rows).toHaveLength(2)
  })

  it("empty texts per role", () => {
    expect(emptyWarningsText("leader")).toBe(NO_RISKS)
    expect(emptyWarningsText("adviser")).toBe("No risks right now.")
    expect(emptyWarningsText("member")).toBe(NO_RISKS_MINE)
    expect(NO_RISKS_MINE).toBe("No risks on your tasks right now.")
    expect(lastCheckedLine("2026-12-03")).toBe("Last checked Dec 3, 2026.")
  })

  it("reason lines describe the task and its dates", () => {
    const [soon] = risks([t({ dueDate: "2026-11-26", status: "todo", assigneeId: "ana" })])
    expect(reasonLine(soon)).toBe("Due in 2 days, still To do")
    const [late] = risks([t({ dueDate: "2026-11-21", assigneeId: "ana" })])
    expect(reasonLine(late)).toBe("Overdue by 3 days")
    const [none] = risks([t({ dueDate: "2026-11-25", assigneeId: null })])
    expect(reasonLine(none)).toBe("Due tomorrow, no one assigned")
    const [d] = computeRisks({
      tasks: [],
      deliverables: [{ id: "d1", title: "Ch. 2", dueDay: "2026-11-26", submitted: 1, total: 4 }],
      people,
      phases: [],
      today,
    })
    expect(reasonLine(d)).toBe("Due in 2 days, 1 of 4 submitted")
  })
})

describe("risk tags", () => {
  const r = risks([
    t({ id: "mine", dueDate: "2026-11-26", status: "todo", assigneeId: "ana" }),
    t({ id: "benz", dueDate: "2026-11-28", status: "todo", assigneeId: "benz" }),
  ])
  const forLeader = taskRiskMap(r, leader)
  const forAna = taskRiskMap(r, ana)

  it("the server sends Members only their own tasks' risks", () => {
    expect(Object.keys(forLeader).sort()).toEqual(["benz", "mine"])
    expect(Object.keys(forAna)).toEqual(["mine"])
  })

  it("cards and rows: High/Medium only, no reason; Low only in the panel", () => {
    const mine = { status: "todo" as const, assigneeId: "ana" }
    expect(taskTag(forLeader.mine, mine, leader, "card")).toEqual({ level: "high", reason: null })
    expect(taskTag(forLeader.benz, { status: "todo", assigneeId: "benz" }, leader, "card")).toEqual(
      {
        level: "medium",
        reason: null,
      },
    )
    const calm = { status: "in_progress" as const, assigneeId: "carlo" }
    expect(taskTag(undefined, calm, leader, "card")).toBeNull()
    expect(taskTag(undefined, calm, leader, "panel")).toEqual({ level: "low", reason: null })
  })

  it("panel reason for Leaders, Advisers and the assignee only", () => {
    const mine = { status: "todo" as const, assigneeId: "ana" }
    expect(taskTag(forLeader.mine, mine, leader, "panel")?.reason).toBe(
      "Due in 2 days, still To do",
    )
    expect(taskTag(forLeader.mine, mine, adviser, "panel")?.reason).toBe(
      "Due in 2 days, still To do",
    )
    expect(taskTag(forAna.mine, mine, ana, "panel")?.reason).toBe("Due in 2 days, still To do")
    expect(panelTagText(taskTag(forAna.mine, mine, ana, "panel")!)).toBe(
      "Risk: High · Due in 2 days, still To do",
    )
  })

  it("Members: no tag (not even Low) on others' tasks; Done tasks: none", () => {
    const others = { status: "todo" as const, assigneeId: "benz" }
    expect(taskTag(forAna.benz, others, ana, "card")).toBeNull()
    expect(taskTag(undefined, others, ana, "panel")).toBeNull()
    expect(
      taskTag(forLeader.mine, { status: "done", assigneeId: "ana" }, leader, "panel"),
    ).toBeNull()
    expect(panelTagText({ level: "low", reason: null })).toBe("Risk: Low")
  })
})

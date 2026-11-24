import { describe, expect, it } from "vitest"
import { manilaToday } from "@/lib/format"
import {
  candidatesFor,
  codeAction,
  codeSentence,
  computeRisks,
  groupRisks,
  memberLoadLine,
  type RiskPerson,
  type RiskTask,
  visibleRisks,
} from "./risk"
import { codeSentences, riskFacts, riskSentences, sentenceFor } from "./risk-ai"

const today = "2026-11-24" // Tuesday
const now = new Date("2026-11-24T02:00:00Z") // 10:00 AM Manila

const people: RiskPerson[] = [
  { userId: "carlo", name: "Carlo", role: "leader", active: true, onTimeMonth: 2 },
  { userId: "ana", name: "Ana", role: "member", active: true, onTimeMonth: 5 },
  { userId: "benz", name: "Benz", role: "member", active: true, onTimeMonth: 1 },
  { userId: "cruz", name: "Prof. Cruz", role: "adviser", active: true, onTimeMonth: 0 },
  { userId: "gone", name: "Former", role: "member", active: false, onTimeMonth: 9 },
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

describe("risk rules", () => {
  it("overdue is high; done and far-future items are ignored", () => {
    const r = risks([
      t({ dueDate: "2026-11-23" }),
      t({ dueDate: "2026-11-20", status: "done" }),
      t({ dueDate: "2026-12-30" }),
    ])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ level: "high", daysLeft: -1 })
    expect(r[0].reasons).toContain("overdue")
  })

  it("due ≤ 3 days and still To do is high; In progress is not", () => {
    const r = risks([
      t({ dueDate: "2026-11-27", status: "todo" }),
      t({ dueDate: "2026-11-27", status: "in_progress" }),
    ])
    const soon = r.filter((x) => x.reasons.includes("soon_todo"))
    expect(soon.map((x) => x.status)).toEqual(["todo"])
    expect(soon[0].level).toBe("high")
  })

  it("due in 4–7 days and To do is medium", () => {
    const r = risks([
      t({ dueDate: "2026-11-28", status: "todo" }),
      t({ dueDate: "2026-12-01", status: "todo" }),
      t({ dueDate: "2026-12-02", status: "todo" }),
    ])
    const week = r.filter((x) => x.reasons.includes("week_todo"))
    // Dec 2 is 8 days away: outside the week rule.
    expect(week.map((x) => [x.dueDate, x.level])).toEqual([
      ["2026-11-28", "medium"],
      ["2026-12-01", "medium"],
    ])
  })

  it("unassigned and due within 7 days is high; later unassigned is not", () => {
    const r = risks([
      t({ dueDate: "2026-12-01", assigneeId: null }),
      t({ dueDate: "2026-12-02", assigneeId: null }),
    ])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ level: "high", reasons: ["unassigned_soon"] })
  })

  it("≥ 3 other open items for the same person within ±2 days is high", () => {
    const tasks = [
      t({ dueDate: "2026-12-04", assigneeId: "ana" }),
      t({ dueDate: "2026-12-02", assigneeId: "ana" }),
      t({ dueDate: "2026-12-06", assigneeId: "ana" }),
      t({ dueDate: "2026-12-05", assigneeId: "ana" }),
    ]
    const r = risks(tasks).filter((x) => x.reasons.includes("cluster"))
    // Only Dec 4 has 3 others within ±2 days (Dec 2, 5, 6); Dec 5 has 2 (Dec 2 is 3 days off).
    expect(r.map((x) => x.dueDate)).toEqual(["2026-12-04"])
    expect(r.every((x) => x.level === "high")).toBe(true)
  })

  it("busiest person with ≥ 2 more open items than the median is medium", () => {
    const tasks = [
      t({ dueDate: "2026-12-07", assigneeId: "ana" }),
      t({ dueDate: null, assigneeId: "ana" }),
      t({ dueDate: null, assigneeId: "ana" }),
      t({ dueDate: null, assigneeId: "benz" }),
    ]
    const r = risks(tasks)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ level: "medium", reasons: ["heavy"], assigneeOpen: 3 })
  })

  it("Manila day edges: due today counts as 0 days left; 14 days ahead is in, 15 is out", () => {
    expect(manilaToday(new Date("2026-11-23T16:00:00Z"))).toBe("2026-11-24")
    const r = risks([
      t({ dueDate: "2026-11-24", status: "todo" }),
      t({ dueDate: "2026-12-08", assigneeId: null, status: "todo" }),
      t({ dueDate: "2026-12-09", assigneeId: null, status: "todo" }),
    ])
    expect(r.map((x) => x.daysLeft)).toEqual([0])
  })

  it("high sorts before medium, then by due date", () => {
    const r = risks([
      t({ dueDate: "2026-11-29", status: "todo" }),
      t({ dueDate: "2026-11-26", status: "todo" }),
      t({ dueDate: "2026-11-20" }),
    ])
    expect(r.map((x) => x.level)).toEqual(["high", "high", "medium"])
    expect(r[2].reasons).toContain("week_todo")
    expect(r[0].dueDate).toBe("2026-11-20")
  })

  it("deliverables with missing submissions near the deadline", () => {
    const r = computeRisks({
      tasks: [],
      deliverables: [
        { id: "d1", title: "Ch.2", dueDay: "2026-11-25", submitted: 1, total: 4 },
        { id: "d2", title: "Ch.3", dueDay: "2026-11-25", submitted: 4, total: 4 },
        { id: "d3", title: "Ch.4", dueDay: "2026-11-30", submitted: 3, total: 4 },
      ],
      people,
      phases: [],
      today,
    })
    expect(r.map((x) => [x.id, x.level])).toEqual([
      ["d1", "high"],
      ["d3", "medium"],
    ])
    expect(codeSentence(r[0], now)).toContain("1 of 4 submitted")
  })

  it("groups by phase when present, ungrouped last; dismissed keys hidden", () => {
    const r = computeRisks({
      tasks: [t({ dueDate: "2026-11-23" }), t({ dueDate: "2026-11-22" })],
      deliverables: [],
      people,
      phases: [{ name: "Data gathering", startDate: "2026-11-23", endDate: "2026-11-30" }],
      today,
    })
    expect(groupRisks(r).map((g) => g.group)).toEqual(["Data gathering", null])
    expect(visibleRisks(r, new Set([r[0].key]))).toHaveLength(1)
  })
})

describe("who could take it", () => {
  it("fewest open items due in the window; never Advisers, former members or the assignee", () => {
    const tasks = [
      t({ dueDate: "2026-11-30", assigneeId: "carlo" }),
      t({ dueDate: "2026-11-30", assigneeId: "carlo" }),
      t({ dueDate: "2026-11-30", assigneeId: "benz" }),
    ]
    const c = candidatesFor("ana", people, tasks, today)
    expect(c.map((x) => x.userId)).toEqual(["benz", "carlo"])
    expect(c.some((x) => x.userId === "cruz" || x.userId === "gone")).toBe(false)
  })

  it("ties go to most on-time this month", () => {
    const c = candidatesFor("carlo", people, [], today)
    expect(c.map((x) => x.userId)).toEqual(["ana", "benz"])
  })
})

describe("member load line (code only)", () => {
  it("shows at 4 items due within 7 days, names the weekday of the last", () => {
    const tasks = [
      t({ dueDate: "2026-11-23", assigneeId: "ana" }),
      t({ dueDate: "2026-11-25", assigneeId: "ana" }),
      t({ dueDate: "2026-11-26", assigneeId: "ana" }),
      t({ dueDate: "2026-11-27", assigneeId: "ana" }),
    ]
    expect(memberLoadLine("ana", tasks, today)).toBe(
      "You have 4 items due by Friday. Talk to your Leader if you need help.",
    )
    expect(memberLoadLine("ana", tasks.slice(1), today)).toBeNull()
    expect(memberLoadLine("benz", tasks, today)).toBeNull()
  })
})

describe("AI sentences", () => {
  const tasks = [
    t({ title: "Survey analysis", dueDate: "2026-11-23", assigneeId: "ana" }),
    t({ dueDate: "2026-11-25", assigneeId: null }),
  ]
  const r = risks(tasks)

  it("facts list names, numbers and candidates only (no ids)", () => {
    const f = riskFacts(r, today)
    expect(f.ids).toEqual(["R1", "R2"])
    expect(f.text).toContain('"Survey analysis"')
    expect(f.text).toContain("could take it")
    expect(f.text).not.toContain(r[0].id)
  })

  it("keeps valid items and falls back per item for missing or judging ones", () => {
    const out = riskSentences(
      {
        items: [
          {
            id: "R1",
            text: "#1 Survey analysis is at risk of delay.",
            action: "Suggested: move #1 to Benz.",
          },
          { id: "R2", text: "Ana is lazy.", action: "x" },
        ],
      },
      r,
      now,
    )
    expect(out.usedAi).toBe(true)
    expect(out.sentences[0]).toMatchObject({ ai: true, action: "Suggested: move #1 to Benz." })
    expect(out.sentences[1]).toMatchObject({ ai: false, text: codeSentence(r[1], now) })
  })

  it("malformed JSON → code-only", () => {
    const out = riskSentences("not json", r, now)
    expect(out.usedAi).toBe(false)
    expect(out.sentences).toEqual(codeSentences(r, now))
  })

  it("a move to someone not listed is replaced by the code's action", () => {
    const out = riskSentences(
      { items: [{ id: "R1", text: "At risk.", action: "Suggested: move it to Prof. Cruz." }] },
      r,
      now,
    )
    expect(out.sentences[0].action).toBe(codeAction(r[0]))
  })

  it("stored AI sentence is shown only while its facts still hold", () => {
    const stored = {
      risks: r,
      sentences: riskSentences({ items: [{ id: "R1", text: "AI line.", action: "" }] }, r, now)
        .sentences,
    }
    expect(sentenceFor(r[0], stored, now)).toMatchObject({ text: "AI line.", ai: true })
    const moved = { ...r[0], assigneeId: "benz" }
    expect(sentenceFor(moved, stored, now).ai).toBe(false)
  })
})

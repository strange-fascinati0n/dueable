import { describe, expect, it } from "vitest"
import { buildContext, type ContextInput } from "@/features/assistant/service"
import type { ReportData } from "@/features/reports/service"
import {
  aiSafeBriefTexts,
  aiSafePeople,
  aiSafeReport,
  aiSafeRisks,
  excludeFromContext,
  mergeSentences,
} from "./ai-filter"
import type { RiskItem } from "./risk"
import { codeSentences, riskFacts } from "./risk-ai"
import { warningRows } from "./warnings"

const ANA = "00000000-0000-4000-8000-0000000000a1"
const BEN = "00000000-0000-4000-8000-0000000000b2"
const CARLO = "00000000-0000-4000-8000-0000000000c3"
const OUT = new Set([BEN])
const now = new Date("2026-12-06T02:00:00Z")

const c = {
  open: 2,
  overdue: 1,
  done: 3,
  onTime: 2,
  withDue: 3,
  subs: { onTime: 1, late: 0, missing: 0 },
  meetings: null,
} as unknown as ContextInput["insightRows"][number]["c"]

function ctx(meId = CARLO): Omit<ContextInput, "now"> {
  return {
    role: "leader",
    me: { id: meId, name: meId === BEN ? "Ben Cruz" : "Carlo Mendoza" },
    project: { id: "p1", name: "Thesis Group 3", archived: false },
    tasks: [
      { number: 1, title: "Survey form", status: "todo", dueDate: "2026-12-08", assigneeId: ANA },
      {
        number: 2,
        title: "Ben secret task",
        status: "todo",
        dueDate: "2026-12-07",
        assigneeId: BEN,
      },
      { number: 3, title: "Unassigned task", status: "todo", dueDate: null, assigneeId: null },
    ],
    people: [
      { userId: ANA, name: "Ana Reyes", role: "member", active: true },
      { userId: BEN, name: "Ben Cruz", role: "member", active: true },
      { userId: CARLO, name: "Carlo Mendoza", role: "leader", active: true },
    ],
    deliverables: [
      {
        id: "d1",
        title: "Chapter 1",
        dueAt: new Date("2026-12-10T15:59:00Z"),
        submitted: 1,
        total: 3,
        toReview: 1,
        assignedToMe: true,
        myStatus: "submitted",
      },
    ],
    reviews: [
      {
        deliverableId: "d1",
        deliverableTitle: "Chapter 1",
        submitterName: "Ben Cruz",
        submitterId: BEN,
      },
    ],
    meetings: [],
    phases: [],
    insightRows: [
      { userId: ANA, name: "Ana Reyes", role: "member", c },
      { userId: BEN, name: "Ben Cruz", role: "member", c },
    ],
    risks: [],
  }
}

function risk(p: Partial<RiskItem>): RiskItem {
  return {
    key: "task:x",
    kind: "task",
    id: "x",
    number: 1,
    title: "T",
    status: "todo",
    dueDate: "2026-12-08",
    daysLeft: 2,
    level: "high",
    reasons: ["heavy"],
    assigneeId: ANA,
    assigneeName: "Ana Reyes",
    assigneeOpen: 5,
    assigneeDueNear: 2,
    group: null,
    candidates: [],
    ...p,
  }
}

describe("Ask Dueable context opt-out", () => {
  it("drops the person's tasks, name, numbers and reviews", () => {
    const text = buildContext({ ...excludeFromContext(ctx(), OUT), now }).text
    expect(text).not.toContain("Ben")
    expect(text).not.toContain("secret")
    expect(text).toContain("Survey form")
    expect(text).toContain("Ana Reyes")
    expect(text).toContain("Unassigned task")
  })

  it("an opted-out viewer's own name and status are left out too", () => {
    const text = buildContext({ ...excludeFromContext(ctx(BEN), OUT), now }).text
    expect(text).not.toContain("Ben")
    expect(text).toContain("You: (Leader)")
    expect(text).not.toContain("you: submitted")
  })

  it("nobody opted out → unchanged", () => {
    const input = ctx()
    expect(excludeFromContext(input, new Set())).toBe(input)
  })
})

describe("risk sentences opt-out", () => {
  const risks = [
    risk({
      key: "task:a",
      assigneeId: ANA,
      assigneeName: "Ana Reyes",
      candidates: [
        { userId: BEN, name: "Ben Cruz", dueInWindow: 0 },
        { userId: CARLO, name: "Carlo Mendoza", dueInWindow: 1 },
      ],
    }),
    risk({
      key: "task:b",
      number: 2,
      title: "Ben task",
      assigneeId: BEN,
      assigneeName: "Ben Cruz",
    }),
  ]

  it("their tasks aren't sent and they're never a candidate", () => {
    const safe = aiSafeRisks(risks, OUT)
    expect(safe.map((r) => r.key)).toEqual(["task:a"])
    expect(safe[0].candidates.map((x) => x.userId)).toEqual([CARLO])
    const facts = riskFacts(safe, "2026-12-06")
    expect(facts.text).not.toContain("Ben")
    expect(facts.ids).toEqual(["R1"])
  })

  it("risks not sent keep the code sentence", () => {
    const code = codeSentences(risks, now)
    const ai = [{ key: "task:a", text: "AI words", action: null, ai: true }]
    const merged = mergeSentences(code, ai)
    expect(merged.sentences.map((s) => s.ai)).toEqual([true, false])
    expect(merged.sentences[1]).toEqual(code[1])
    expect(merged.usedAi).toBe(true)
  })

  it("stored sentences about or naming them stay out of the Ask Dueable context", () => {
    const data = {
      risks,
      sentences: [
        { key: "task:a", text: "Ana's task; Ben Cruz could take it.", action: null, ai: false },
        { key: "task:b", text: "Ben task is at risk.", action: null, ai: true },
      ],
    }
    expect(aiSafeBriefTexts(data, OUT)).toEqual([])
    expect(aiSafeBriefTexts(data, new Set())).toHaveLength(2)
  })

  it("code-only Early warnings rows are unchanged", () => {
    const { rows } = warningRows(risks, { id: CARLO, role: "leader" })
    expect(rows.map((r) => r.key)).toEqual(["task:a", "task:b"])
  })
})

describe("minutes and report drafts", () => {
  it("minutes name list drops them", () => {
    const people = [
      { userId: ANA, name: "Ana", fullName: "Ana Reyes" },
      { userId: BEN, name: "Ben", fullName: "Ben Cruz" },
    ]
    expect(aiSafePeople(people, OUT).map((p) => p.userId)).toEqual([ANA])
  })

  it("report facts drop their attendance, done titles and next deadlines", () => {
    const data = {
      members: [
        { userId: ANA, name: "Ana Reyes", meetings: "2/2" },
        { userId: BEN, name: "Ben Cruz", meetings: "1/2" },
      ],
    } as unknown as ReportData
    const out = aiSafeReport(
      data,
      {
        doneTitles: ["Ana done", "Ben done"],
        doneAssigneeIds: [ANA, BEN],
        next: [
          { title: "Ana next", dueDate: "2026-12-09", assigneeId: ANA },
          { title: "Ben next", dueDate: "2026-12-09", assigneeId: BEN },
        ],
      },
      OUT,
    )
    expect(out.data.members.map((m) => m.userId)).toEqual([ANA])
    expect(out.extras.doneTitles).toEqual(["Ana done"])
    expect(out.extras.next.map((n) => n.title)).toEqual(["Ana next"])
  })
})

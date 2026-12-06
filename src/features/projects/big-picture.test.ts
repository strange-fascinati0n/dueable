import { describe, expect, it } from "vitest"
import { createProjectInput } from "./schema"
import {
  canSeeOverview,
  filesLine,
  storageLine,
  groupBySchool,
  groupTotals,
  healthLevel,
  nextDeadline,
  NO_SCHOOL,
  onTimeWindow,
  overviewRows,
  projectHealth,
  projectStatus,
  riskPart,
  schoolKey,
  schoolLine,
  sortProjects,
  summarizeProject,
  type SummaryTask,
} from "./service"

// Sat Dec 5, 2026, 10:00 in Manila.
const NOW = new Date("2026-12-05T02:00:00Z")

describe("projectStatus", () => {
  it("archived wins over risks", () => {
    expect(projectStatus({ archived: true, high: 3, totalTasks: 5 })).toEqual({
      kind: "archived",
      label: "Archived",
      detail: null,
    })
  })
  it("at risk with ≥ 1 High", () => {
    expect(projectStatus({ archived: false, high: 1, totalTasks: 5 }).detail).toBe("1 high risk")
    const s = projectStatus({ archived: false, high: 2, totalTasks: 5 })
    expect(s).toEqual({ kind: "at_risk", label: "At risk", detail: "2 high risks" })
  })
  it("on track, with 'No tasks yet' when empty", () => {
    expect(projectStatus({ archived: false, high: 0, totalTasks: 4 })).toEqual({
      kind: "on_track",
      label: "On track",
      detail: null,
    })
    expect(projectStatus({ archived: false, high: 0, totalTasks: 0 }).detail).toBe("No tasks yet")
  })
})

describe("projectHealth", () => {
  it("no tasks → null (Not enough data yet)", () => {
    expect(
      projectHealth({ done: 0, total: 0, finished: 0, onTime: 0, high: 0, medium: 0 }),
    ).toBeNull()
  })
  it("40% progress + 40% on time + 20% risk, rounded", () => {
    // progress 64, on time 80, risk 100 − 20·1 − 5·4 = 60 → 25.6 + 32 + 12 = 69.6 → 70
    const h = projectHealth({ done: 16, total: 25, finished: 10, onTime: 8, high: 1, medium: 4 })!
    expect(h).toMatchObject({ score: 70, level: "fair", label: "Fair", progress: 64, onTime: 80 })
    expect(h.risk).toBe(60)
    expect(h.onTimeFromProgress).toBe(false)
  })
  it("nothing finished in 30 days → on time uses progress", () => {
    const h = projectHealth({ done: 1, total: 2, finished: 0, onTime: 0, high: 0, medium: 0 })!
    expect(h.onTime).toBe(50)
    expect(h.onTimeFromProgress).toBe(true)
    expect(h.score).toBe(60) // 20 + 20 + 20
  })
  it("many risks floor the risk part at 0", () => {
    expect(riskPart(6, 0)).toBe(0)
    expect(riskPart(4, 5)).toBe(0)
    expect(riskPart(0, 3)).toBe(85)
    const h = projectHealth({ done: 10, total: 10, finished: 4, onTime: 4, high: 9, medium: 9 })!
    expect(h.risk).toBe(0)
    expect(h.score).toBe(80)
  })
  it("labels at 49/50/74/75", () => {
    expect(healthLevel(49)).toBe("attention")
    expect(healthLevel(50)).toBe("fair")
    expect(healthLevel(74)).toBe("fair")
    expect(healthLevel(75)).toBe("good")
  })
})

describe("onTimeWindow", () => {
  it("counts tasks with a due date finished in the last 30 days (Manila day)", () => {
    const tasks = [
      {
        status: "done" as const,
        dueDate: "2026-12-01",
        completedAt: new Date("2026-11-30T15:59:00Z"),
      }, // Dec 1 Manila → on time
      {
        status: "done" as const,
        dueDate: "2026-12-01",
        completedAt: new Date("2026-12-01T16:00:00Z"),
      }, // Dec 2 → late
      { status: "done" as const, dueDate: null, completedAt: new Date("2026-12-01T00:00:00Z") },
      {
        status: "done" as const,
        dueDate: "2026-10-01",
        completedAt: new Date("2026-10-01T00:00:00Z"),
      }, // too old
      { status: "todo" as const, dueDate: "2026-12-01", completedAt: null },
    ]
    expect(onTimeWindow(tasks, NOW)).toEqual({ finished: 2, onTime: 1 })
  })
})

describe("school grouping", () => {
  it("normalises case and spaces", () => {
    expect(schoolKey("  PUP   Manila ")).toBe("pup manila")
    expect(schoolKey(null)).toBe("")
  })
  it("school · section line", () => {
    expect(schoolLine("PUP Manila", "BSIT 3-1")).toBe("PUP Manila · BSIT 3-1")
    expect(schoolLine(null, "BSIT 3-1")).toBe("BSIT 3-1")
    expect(schoolLine(null, null)).toBeNull()
  })
  it("groups only with ≥ 2 different schools; No school set last", () => {
    const rows = [
      { id: 1, school: "pup manila" },
      { id: 2, school: "San Roque National High School" },
      { id: 3, school: null },
      { id: 4, school: "PUP  Manila" },
    ]
    const g = groupBySchool(rows)!
    expect(g.map((x) => x.label)).toEqual([
      "pup manila",
      "San Roque National High School",
      NO_SCHOOL,
    ])
    expect(g[0].rows.map((r) => r.id)).toEqual([1, 4])
    expect(groupBySchool([{ school: "PUP" }, { school: "pup " }, { school: null }])).toBeNull()
    expect(groupBySchool([{ school: null }])).toBeNull()
  })
  it("group totals", () => {
    const at = projectStatus({ archived: false, high: 1, totalTasks: 1 })
    const ok = projectStatus({ archived: false, high: 0, totalTasks: 1 })
    expect(groupTotals([{ status: at }, { status: ok }, { status: at }])).toBe(
      "3 projects · 2 at risk",
    )
    expect(groupTotals([{ status: ok }])).toBe("1 project · 0 at risk")
  })
})

describe("Overview visibility", () => {
  it("never includes projects where the viewer is a Member", () => {
    const rows = [
      { id: "a", role: "member" as const },
      { id: "b", role: "leader" as const },
      { id: "c", role: "adviser" as const },
    ]
    expect(overviewRows(rows).map((r) => r.id)).toEqual(["b", "c"])
    expect(canSeeOverview([{ role: "member" }])).toBe(false)
    expect(canSeeOverview([{ role: "member" }, { role: "adviser" }])).toBe(true)
  })
})

describe("school and section input", () => {
  it("trims, collapses spaces and stores empty as null", () => {
    const base = { name: "G3", template: "blank" as const }
    expect(
      createProjectInput.parse({ ...base, school: "  PUP   Manila ", section: " " }),
    ).toMatchObject({ school: "PUP Manila", section: null })
    expect(createProjectInput.parse(base)).toMatchObject({ school: null, section: null })
    expect(createProjectInput.safeParse({ ...base, school: "x".repeat(81) }).success).toBe(false)
    expect(createProjectInput.safeParse({ ...base, section: "x".repeat(41) }).success).toBe(false)
  })
})

const task = (o: Partial<SummaryTask>): SummaryTask => ({
  id: crypto.randomUUID(),
  number: 1,
  title: "T",
  status: "todo",
  dueDate: null,
  assigneeId: null,
  completedAt: null,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  ...o,
})

describe("summarizeProject", () => {
  const people = [
    { userId: "me", role: "member" as const },
    { userId: "lead", role: "leader" as const },
  ]
  const tasks = [
    task({ status: "todo", dueDate: "2026-12-01", assigneeId: "lead" }), // overdue → High
    task({ status: "in_progress", dueDate: "2026-12-09", assigneeId: "me" }),
    task({
      status: "done",
      dueDate: "2026-12-03",
      assigneeId: "me",
      completedAt: new Date("2026-12-02T03:00:00Z"),
    }),
  ]
  it("Leaders get project-wide numbers", () => {
    const s = summarizeProject({
      archived: false,
      tasks,
      deliverables: [],
      people,
      viewer: { id: "lead", role: "leader" },
      now: NOW,
    })
    expect(s.status.kind).toBe("at_risk")
    expect(s.high).toBe(1)
    expect(s.overdue).toBe(1)
    expect(s.progress).toBe(33)
    expect(s.nextDue).toBe("2026-12-09")
    expect(s.doneWeeks).toHaveLength(8)
    expect(s.doneWeeks.at(-1)!.done).toBe(1)
  })
  it("Members get their own overdue and next deadline; status stays project-wide", () => {
    const s = summarizeProject({
      archived: false,
      tasks,
      deliverables: [
        { id: "d", title: "D", dueDay: "2026-12-07", submitted: 0, total: 1, assignees: ["me"] },
      ],
      people,
      viewer: { id: "me", role: "member" },
      now: NOW,
    })
    expect(s.overdue).toBe(0)
    expect(s.nextDue).toBe("2026-12-07")
    expect(s.status.kind).toBe("at_risk")
  })
  it("no tasks → no health, On track · No tasks yet", () => {
    const s = summarizeProject({
      archived: false,
      tasks: [],
      deliverables: [],
      people,
      viewer: { id: "lead", role: "leader" },
      now: NOW,
    })
    expect(s.health).toBeNull()
    expect(s.status.detail).toBe("No tasks yet")
  })
})

describe("nextDeadline", () => {
  it("skips done tasks, past days and fully submitted deliverables", () => {
    expect(
      nextDeadline(
        [
          { status: "done", dueDate: "2026-12-06" },
          { status: "todo", dueDate: "2026-12-04" },
          { status: "todo", dueDate: "2026-12-12" },
        ],
        [{ dueDay: "2026-12-08", submitted: 3, total: 3 }],
        "2026-12-05",
      ),
    ).toBe("2026-12-12")
  })
})

describe("sortProjects", () => {
  const row = (name: string, score: number | null, overdue: number) => ({
    name,
    status: projectStatus({ archived: false, high: 0, totalTasks: 1 }),
    health:
      score === null
        ? null
        : projectHealth({ done: score, total: 100, finished: 0, onTime: 0, high: 0, medium: 0 }),
    progress: null,
    overdue,
    high: 0,
    nextDue: null,
  })
  it("sorts by health with no-data last in either direction", () => {
    const rows = [row("B", 40, 0), row("A", null, 0), row("C", 90, 0)]
    expect(sortProjects(rows, "health", "desc").map((r) => r.name)).toEqual(["C", "B", "A"])
    expect(sortProjects(rows, "health", "asc").map((r) => r.name)).toEqual(["B", "C", "A"])
  })
  it("ties fall back to name", () => {
    const rows = [row("b", 50, 2), row("A", 50, 2)]
    expect(sortProjects(rows, "overdue", "desc").map((r) => r.name)).toEqual(["A", "b"])
  })
})

describe("storage lines", () => {
  it("formats per project and app-wide", () => {
    expect(filesLine(0)).toBe("Files: 0 B")
    expect(filesLine(120 * 1024 * 1024)).toBe("Files: 120 MB")
    expect(storageLine(120 * 1024 * 1024, 2.1 * 1024 ** 3, 8 * 1024 ** 3)).toBe(
      "This project: 120 MB · Dueable: 2.1 GB of 8 GB used",
    )
  })
})

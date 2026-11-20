import { describe, expect, it } from "vitest"
import {
  allowedStatuses,
  canArchiveTask,
  canAssignTo,
  canEditTask,
  checkMove,
  checklistLabel,
  completedAtFor,
  DONE_LOCKED_NOTE,
  dueInfo,
  HTTPS_ONLY,
  isOverdue,
  ONLY_LEADER_DONE,
  readOnlyNote,
  sortTasks,
  validateLink,
} from "./service"

const ME = "me"
const own = { status: "todo" as const, assigneeId: ME, createdById: "x" }
const created = { status: "in_progress" as const, assigneeId: null, createdById: ME }
const other = { status: "todo" as const, assigneeId: "ana", createdById: "carlo" }
const ownDone = { ...own, status: "done" as const }

describe("status transition matrix", () => {
  it("leader can move any task anywhere", () => {
    expect(allowedStatuses("leader", other, ME)).toEqual([
      "todo",
      "in_progress",
      "for_review",
      "done",
    ])
    expect(checkMove("leader", ownDone, ME, "in_progress")).toEqual({ ok: true })
  })
  it("member moves own tasks among To do / In progress / For review only", () => {
    expect(allowedStatuses("member", own, ME)).toEqual(["todo", "in_progress", "for_review"])
    expect(allowedStatuses("member", created, ME)).toEqual(["todo", "in_progress", "for_review"])
    expect(checkMove("member", own, ME, "for_review")).toEqual({ ok: true })
    expect(checkMove("member", own, ME, "done")).toEqual({ ok: false, error: ONLY_LEADER_DONE })
  })
  it("member cannot move a Done task or someone else's task", () => {
    expect(allowedStatuses("member", ownDone, ME)).toEqual([])
    expect(checkMove("member", ownDone, ME, "todo")).toEqual({ ok: false, error: DONE_LOCKED_NOTE })
    expect(allowedStatuses("member", other, ME)).toEqual([])
    expect(checkMove("member", other, ME, "in_progress").ok).toBe(false)
  })
  it("adviser moves nothing", () => {
    expect(allowedStatuses("adviser", own, ME)).toEqual([])
    expect(checkMove("adviser", own, ME, "in_progress").ok).toBe(false)
  })
  it("moving to the same status is a no-op", () => {
    expect(checkMove("adviser", own, ME, "todo")).toEqual({ ok: true })
  })
  it("completedAt is set on Done and cleared when moved out", () => {
    const now = new Date("2026-09-17T00:00:00Z")
    const prev = new Date("2026-09-01T00:00:00Z")
    expect(completedAtFor("for_review", "done", null, now)).toEqual(now)
    expect(completedAtFor("done", "done", prev, now)).toEqual(prev)
    expect(completedAtFor("done", "in_progress", prev, now)).toBeNull()
  })
})

describe("editing, archiving, assigning", () => {
  it("edit rights follow ownership and role", () => {
    expect(canEditTask("leader", other, ME)).toBe(true)
    expect(canEditTask("member", own, ME)).toBe(true)
    expect(canEditTask("member", ownDone, ME)).toBe(false)
    expect(canEditTask("member", other, ME)).toBe(false)
    expect(canEditTask("adviser", own, ME)).toBe(false)
  })
  it("archive: leader any, member only tasks they created", () => {
    expect(canArchiveTask("leader", other, ME)).toBe(true)
    expect(canArchiveTask("member", created, ME)).toBe(true)
    expect(canArchiveTask("member", own, ME)).toBe(false)
    expect(canArchiveTask("adviser", created, ME)).toBe(false)
  })
  it("members assign only self or unassigned", () => {
    expect(canAssignTo("member", ME, ME)).toBe(true)
    expect(canAssignTo("member", ME, null)).toBe(true)
    expect(canAssignTo("member", ME, "ana")).toBe(false)
    expect(canAssignTo("leader", ME, "ana")).toBe(true)
    expect(canAssignTo("adviser", ME, null)).toBe(false)
  })
  it("read-only notes use exact wording", () => {
    expect(readOnlyNote("member", other, ME, "Ana Reyes")).toBe(
      "Only Ana Reyes or a Leader can edit this task.",
    )
    expect(readOnlyNote("member", ownDone, ME, "Me")).toBe(DONE_LOCKED_NOTE)
    expect(readOnlyNote("member", own, ME, "Me")).toBeNull()
    expect(readOnlyNote("adviser", own, ME, "Me")).toBeNull()
  })
})

describe("due labels at Manila boundaries", () => {
  const now = new Date("2026-09-17T04:00:00Z")
  const today = "2026-09-17"
  it("overdue only after the due day ends in Manila", () => {
    expect(isOverdue("2026-09-16", "todo", today)).toBe(true)
    expect(isOverdue("2026-09-17", "todo", today)).toBe(false)
    expect(isOverdue("2026-09-16", "done", today)).toBe(false)
    expect(isOverdue(null, "todo", today)).toBe(false)
  })
  it("labels", () => {
    expect(dueInfo("2026-09-16", "todo", today, now)).toMatchObject({
      label: "Overdue · Sep 16",
      tone: "danger",
    })
    expect(dueInfo("2026-09-17", "todo", today, now)).toMatchObject({
      label: "Due today",
      tone: "warning",
    })
    expect(dueInfo("2026-09-18", "todo", today, now)).toMatchObject({
      label: "Due tomorrow",
      tone: "warning",
    })
    expect(dueInfo("2026-09-25", "todo", today, now)).toMatchObject({
      label: "Sep 25",
      tone: "neutral",
    })
    expect(dueInfo("2027-01-05", "todo", today, now).label).toBe("Jan 5, 2027")
    expect(dueInfo(null, "todo", today, now).label).toBeNull()
  })
})

describe("board sort order", () => {
  const today = "2026-09-17"
  const t = (
    number: number,
    dueDate: string | null,
    priority: "low" | "medium" | "high",
    status = "todo" as const,
  ) => ({
    number,
    dueDate,
    priority,
    status,
  })
  it("overdue first, then due asc, none last, then priority, then number", () => {
    const sorted = sortTasks(
      [
        t(1, null, "high"),
        t(2, "2026-09-20", "low"),
        t(3, "2026-09-10", "low"),
        t(4, "2026-09-20", "high"),
        t(5, null, "low"),
        t(6, "2026-09-18", "medium"),
        t(7, null, "high"),
      ],
      today,
    ).map((x) => x.number)
    expect(sorted).toEqual([3, 6, 4, 2, 1, 7, 5])
  })
  it("priority sort puts High first", () => {
    const sorted = sortTasks([t(1, null, "low"), t(2, null, "high")], today, "priority").map(
      (x) => x.number,
    )
    expect(sorted).toEqual([2, 1])
  })
})

describe("links", () => {
  it("only https", () => {
    expect(validateLink("http://example.com")).toEqual({ ok: false, error: HTTPS_ONLY })
    expect(validateLink("javascript:alert(1)")).toEqual({ ok: false, error: HTTPS_ONLY })
    expect(validateLink("not a url")).toEqual({ ok: false, error: HTTPS_ONLY })
    expect(validateLink("https://localhost")).toEqual({ ok: false, error: HTTPS_ONLY })
  })
  it("detects Google labels and defaults to host", () => {
    expect(validateLink("https://docs.google.com/document/d/x/edit")).toMatchObject({
      label: "Google Doc",
    })
    expect(validateLink("https://docs.google.com/spreadsheets/d/x")).toMatchObject({
      label: "Google Sheet",
    })
    expect(validateLink("https://docs.google.com/presentation/d/x")).toMatchObject({
      label: "Google Slides",
    })
    expect(validateLink("https://drive.google.com/file/d/x")).toMatchObject({
      label: "Google Drive file",
    })
    expect(validateLink("https://www.canva.com/design/x")).toMatchObject({ label: "canva.com" })
    expect(validateLink("https://example.com/a", " My notes ")).toMatchObject({ label: "My notes" })
  })
})

describe("checklist label", () => {
  it("2/5 or nothing", () => {
    expect(checklistLabel(2, 5)).toBe("2/5")
    expect(checklistLabel(0, 0)).toBeNull()
  })
})

import { describe, expect, it } from "vitest"
import { DONE_LOCKED_NOTE } from "@/features/tasks/service"
import { manilaDay, manilaTime } from "@/lib/format"
import {
  agendaGroups,
  AGENDA_EMPTY,
  type CalDeliverable,
  type CalItem,
  type CalTask,
  canDragDeliverable,
  canDragTask,
  deadlineConfirmTitle,
  deadlineTone,
  deliverableDay,
  emptyMonthText,
  filterItems,
  monthGrid,
  monthLabel,
  moreLabel,
  moveDueAtToDay,
  parseCalendarParams,
  shiftAnchor,
  meetingItems,
  proposalItems,
  sortDay,
  splitCell,
  taskLockNote,
  taskMovedText,
  weekDays,
  weekLabel,
} from "./service"

const now = new Date("2026-11-21T04:00:00Z") // Sat Nov 21, 12 PM Manila
const today = "2026-11-21"
const CARLO = { id: "carlo", role: "leader" as const }
const ANA = { id: "ana", role: "member" as const }
const CRUZ = { id: "cruz", role: "adviser" as const }

const task = (n: number, day: string, extra: Partial<CalTask> = {}): CalTask => ({
  kind: "task",
  id: `t${n}`,
  number: n,
  title: `Task ${n}`,
  status: "todo",
  priority: "medium",
  day,
  assigneeId: "ana",
  assigneeName: "Ana Reyes",
  assigneeImage: null,
  createdById: "carlo",
  ownerName: "Ana Reyes",
  ...extra,
})
const deliv = (id: string, dueAt: Date, assignedToMe = true): CalDeliverable => ({
  kind: "deliverable",
  id,
  title: id,
  dueAt,
  day: deliverableDay(dueAt),
  assignedToMe,
})

describe("month grid", () => {
  it("Nov 2026 starts Monday Oct 26 and always has 6 weeks", () => {
    const g = monthGrid("2026-11-15", today)
    expect(g).toHaveLength(42)
    expect(g[0].day).toBe("2026-10-26")
    expect(g[41].day).toBe("2026-12-06")
  })
  it("flags days outside the month and Manila today", () => {
    const g = monthGrid("2026-11-01", today)
    expect(g[0].inMonth).toBe(false)
    expect(g.find((d) => d.day === "2026-11-01")!.inMonth).toBe(true)
    expect(g.find((d) => d.day === "2026-12-01")!.inMonth).toBe(false)
    expect(g.filter((d) => d.isToday).map((d) => d.day)).toEqual(["2026-11-21"])
  })
  it("a month starting on Monday starts the grid on its 1st (Feb 2027)", () => {
    expect(monthGrid("2027-02-10", today)[0].day).toBe("2027-02-01")
  })
  it("week is Monday–Sunday", () => {
    const w = weekDays("2026-11-22", today)
    expect(w[0].day).toBe("2026-11-16")
    expect(w[6].day).toBe("2026-11-22")
  })
})

describe("deliverable placement (Manila)", () => {
  it("11:59 PM Manila Nov 17 (15:59 UTC) lands on Nov 17", () => {
    expect(deliverableDay(new Date("2026-11-17T15:59:00Z"))).toBe("2026-11-17")
  })
  it("00:30 Manila Nov 18 (16:30 UTC Nov 17) lands on Nov 18", () => {
    expect(deliverableDay(new Date("2026-11-17T16:30:00Z"))).toBe("2026-11-18")
  })
  it("moving keeps 11:59 PM Manila", () => {
    const moved = moveDueAtToDay(new Date("2026-11-17T15:59:00Z"), "2026-11-25")
    expect(manilaDay(moved)).toBe("2026-11-25")
    expect(manilaTime(moved)).toBe("23:59")
    expect(moved.toISOString()).toBe("2026-11-25T15:59:00.000Z")
  })
  it("moving across month and year boundaries", () => {
    const due = new Date("2026-12-31T15:59:00Z")
    expect(moveDueAtToDay(due, "2027-01-02").toISOString()).toBe("2027-01-02T15:59:00.000Z")
    expect(moveDueAtToDay(due, "2026-11-30").toISOString()).toBe("2026-11-30T15:59:00.000Z")
    const early = new Date("2026-11-30T16:30:00Z") // Dec 1, 00:30 Manila
    expect(moveDueAtToDay(early, "2027-01-01").toISOString()).toBe("2026-12-31T16:30:00.000Z")
  })
})

describe("drag rights", () => {
  it("Leader drags any task and deliverables", () => {
    expect(canDragTask(CARLO, task(1, today, { assigneeId: "ben" }), false)).toBe(true)
    expect(canDragTask(CARLO, task(1, today, { status: "done" }), false)).toBe(true)
    expect(canDragDeliverable(CARLO, false)).toBe(true)
  })
  it("Member drags own non-Done tasks only, never deliverables", () => {
    expect(canDragTask(ANA, task(1, today), false)).toBe(true)
    expect(canDragTask(ANA, task(1, today, { status: "done" }), false)).toBe(false)
    expect(
      canDragTask(ANA, task(1, today, { assigneeId: "ben", createdById: "carlo" }), false),
    ).toBe(false)
    expect(canDragDeliverable(ANA, false)).toBe(false)
  })
  it("Adviser drags nothing", () => {
    expect(canDragTask(CRUZ, task(1, today), false)).toBe(false)
    expect(canDragDeliverable(CRUZ, false)).toBe(false)
  })
  it("archived project: nobody drags", () => {
    expect(canDragTask(CARLO, task(1, today), true)).toBe(false)
    expect(canDragDeliverable(CARLO, true)).toBe(false)
  })
  it("lock notes reuse the task panel wording", () => {
    const other = task(6, today, { assigneeId: "ben", ownerName: "Ben Cruz" })
    expect(taskLockNote(ANA, other)).toBe("Only Ben Cruz or a Leader can edit this task.")
    expect(taskLockNote(ANA, task(1, today, { status: "done" }))).toBe(DONE_LOCKED_NOTE)
    expect(taskLockNote(ANA, task(1, today))).toBeNull()
  })
})

describe("cells, filters, sorting", () => {
  it("+N more: 3 shown, rest counted", () => {
    const s = splitCell([1, 2, 3, 4, 5])
    expect(s.shown).toEqual([1, 2, 3])
    expect(s.more).toBe(2)
    expect(moreLabel(s.more)).toBe("+2 more")
    expect(splitCell([1, 2, 3]).more).toBe(0)
  })
  const items: CalItem[] = [
    task(1, today),
    task(2, today, { status: "done" }),
    task(3, today, { assigneeId: "ben" }),
    deliv("mine", new Date("2026-11-21T15:59:00Z")),
    deliv("theirs", new Date("2026-11-21T09:00:00Z"), false),
  ]
  it("done hidden unless Show done", () => {
    expect(filterItems(items, { who: "everyone", showDone: false }, "ana")).toHaveLength(4)
    expect(filterItems(items, { who: "everyone", showDone: true }, "ana")).toHaveLength(5)
  })
  it("Me: own tasks and assigned deliverables", () => {
    const ids = filterItems(items, { who: "me", showDone: false }, "ana").map((i) => i.id)
    expect(ids).toEqual(["t1", "mine"])
  })
  it("deliverables first by time, then tasks in board order", () => {
    const sorted = sortDay(
      [
        task(5, today, { priority: "low" }),
        task(4, today, { priority: "high" }),
        ...items.slice(3),
      ],
      today,
    )
    expect(sorted.map((i) => i.id)).toEqual(["theirs", "mine", "t4", "t5"])
  })
  it("meetings sit between deliverables and tasks, by start time, and show for 'Me' too", () => {
    const [late, early] = meetingItems([
      { id: "m2", title: "B", startsAt: new Date("2026-11-21T09:00:00Z"), meetingUrl: null },
      {
        id: "m1",
        title: "A",
        startsAt: new Date("2026-11-21T01:00:00Z"),
        meetingUrl: "https://x.y",
      },
    ])
    expect(early).toMatchObject({ kind: "meeting", day: "2026-11-21", online: true })
    const sorted = sortDay([task(4, today), late, early, ...items.slice(3)], today)
    expect(sorted.map((i) => i.id)).toEqual(["theirs", "mine", "m1", "m2", "t4"])
    expect(filterItems([late], { who: "me", showDone: false }, "ana")).toHaveLength(1)
  })
})

describe("agenda", () => {
  it("groups Today, Tomorrow, then 'Mon, Nov 23'; skips empty days; 14-day window", () => {
    const g = agendaGroups(
      [
        task(1, "2026-11-21"),
        task(2, "2026-11-22"),
        task(3, "2026-11-23"),
        task(4, "2026-12-04"),
        task(5, "2026-12-05"),
      ],
      today,
      today,
      now,
    )
    expect(g.map((x) => x.label)).toEqual([
      "Today · Sat, Nov 21",
      "Tomorrow · Sun, Nov 22",
      "Mon, Nov 23",
      "Fri, Dec 4",
    ])
    expect(AGENDA_EMPTY).toBe("Nothing scheduled in the next 2 weeks.")
  })
})

describe("params, navigation, labels", () => {
  it("parses URL state with safe defaults", () => {
    expect(parseCalendarParams({}, today)).toEqual({
      view: "month",
      date: today,
      filters: { who: "everyone", showDone: false },
    })
    expect(
      parseCalendarParams({ view: "week", date: "2026-02-30", who: "me", done: "1" }, today),
    ).toEqual({ view: "week", date: today, filters: { who: "me", showDone: true } })
    expect(parseCalendarParams({ view: "bogus" }, today).view).toBe("month")
  })
  it("‹ › move months in Month view and weeks in Week view", () => {
    expect(shiftAnchor("month", "2026-12-15", 1)).toBe("2027-01-01")
    expect(shiftAnchor("month", "2026-01-15", -1)).toBe("2025-12-01")
    expect(shiftAnchor("week", "2026-11-21", 1)).toBe("2026-11-23")
  })
  it("labels", () => {
    expect(monthLabel("2026-11-21")).toBe("Nov 2026")
    expect(weekLabel("2026-11-21")).toBe("Nov 16 – 22")
    expect(weekLabel("2026-12-01")).toBe("Nov 30 – Dec 6")
    expect(weekLabel("2026-12-30")).toBe("Dec 28, 2026 – Jan 3, 2027")
    expect(emptyMonthText("2026-11-01")).toBe("Nothing scheduled in November.")
    expect(taskMovedText(6, "2026-11-25", now)).toBe("Moved #6 to Nov 25")
    expect(
      deadlineConfirmTitle("Chapter 2 draft", new Date("2026-11-17T15:59:00Z"), "2026-11-25", now),
    ).toBe("Move “Chapter 2 draft” to Nov 25, 11:59 PM?")
  })
  it("deadline tone: due soon < 48 h, past", () => {
    expect(deadlineTone(new Date(now.getTime() + 47 * 3600_000), now)).toBe("soon")
    expect(deadlineTone(new Date(now.getTime() + 49 * 3600_000), now)).toBe("normal")
    expect(deadlineTone(new Date(now.getTime() - 1000), now)).toBe("past")
  })
})

describe("proposed times", () => {
  const today = "2026-12-04"
  const at = (d: string, t: string) => new Date(`${d}T${t}:00+08:00`)
  const [p] = proposalItems([
    { id: "o1", proposalId: "pr1", title: "Defense prep", startsAt: at("2026-12-10", "15:00") },
  ])
  const [m] = meetingItems([
    { id: "m1", title: "Weekly sync", startsAt: at("2026-12-10", "16:00"), meetingUrl: null },
  ])
  it("land on their Manila day", () => {
    expect(p).toMatchObject({ kind: "proposal", day: "2026-12-10", proposalId: "pr1" })
  })
  it("come after meetings of the same day, even earlier ones", () => {
    expect(sortDay([p, m], today).map((i) => i.kind)).toEqual(["meeting", "proposal"])
  })
  it("show under both Everyone and Me", () => {
    expect(filterItems([p], { who: "me", showDone: false }, "ana")).toEqual([p])
    expect(filterItems([p], { who: "everyone", showDone: false }, "ana")).toEqual([p])
  })
})

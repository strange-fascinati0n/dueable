import { describe, expect, it } from "vitest"
import {
  chartSummary,
  comingUp,
  deltaChip,
  firstActivity,
  myDeliverablesStat,
  niceScale,
  onTimePercent,
  onTimeStat,
  openStat,
  overdueStat,
  reviewStat,
  ringLabel,
  scopeTasks,
  splitAttention,
  statusCounts,
  submissionSeries,
  taskSeries,
  topWorkload,
  weekBuckets,
  type DashTask,
} from "./dashboard"
import type { AttentionItem } from "./service"

// Mon Nov 30, 2026, 12:00 PM Manila. This week: Nov 30 – Dec 6; last week Nov 23 – 29.
const now = new Date("2026-11-30T04:00:00Z")
const today = "2026-11-30"
const long = new Date("2026-01-01T00:00:00Z")
const ME = "me"
const d = (iso: string) => new Date(iso)

const task = (over: Partial<DashTask> & Pick<DashTask, "status">): DashTask => ({
  dueDate: null,
  assigneeId: ME,
  completedAt: null,
  createdAt: long,
  ...over,
})

describe("week buckets", () => {
  it("8 Manila weeks at most, last one 'This week', labels are Mondays", () => {
    const weeks = weekBuckets(now, long)
    expect(weeks).toHaveLength(8)
    expect(weeks[7]).toMatchObject({ startDay: "2026-11-30", label: "This week" })
    expect(weeks[6]).toMatchObject({ startDay: "2026-11-23", label: "Nov 23" })
    expect(weeks[0].startDay).toBe("2026-10-12")
  })
  it("project created mid-week → its week is the first bucket", () => {
    const weeks = weekBuckets(now, d("2026-11-19T02:00:00Z")) // Thu Nov 19
    expect(weeks.map((w) => w.startDay)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"])
  })
  it("brand-new project → one bucket", () => {
    expect(weekBuckets(now, now)).toHaveLength(1)
  })
  it("first activity = earlier of project creation and oldest task", () => {
    const created = d("2026-11-29T00:00:00Z")
    expect(
      firstActivity(created, [task({ status: "todo", createdAt: d("2026-11-01T00:00:00Z") })]),
    ).toEqual(d("2026-11-01T00:00:00Z"))
    expect(firstActivity(created, [])).toEqual(created)
  })
})

describe("task series", () => {
  const weeks = weekBuckets(now, long)
  it("Sun 23:30 Manila lands in that week, Mon 00:10 in the next", () => {
    const s = taskSeries(
      [
        task({ status: "done", completedAt: d("2026-11-29T15:30:00Z") }), // Sun Nov 29, 11:30 PM
        task({ status: "done", completedAt: d("2026-11-29T16:10:00Z") }), // Mon Nov 30, 12:10 AM
      ],
      weeks,
    )
    expect(s.points[6].done).toBe(1)
    expect(s.points[7].done).toBe(1)
  })
  it("due dates are calendar days (Sunday stays in its week)", () => {
    const s = taskSeries(
      [
        task({ status: "todo", dueDate: "2026-11-29" }),
        task({ status: "todo", dueDate: "2026-11-30" }),
      ],
      weeks,
    )
    expect(s.points[6].due).toBe(1)
    expect(s.points[7].due).toBe(1)
  })
  it("no due dates and nothing completed → empty (no zero bars)", () => {
    expect(taskSeries([task({ status: "todo" })], weeks).empty).toBe(true)
  })
  it("archived excluded; Member keeps only own tasks", () => {
    const all = [
      task({ status: "todo", dueDate: "2026-12-01" }),
      task({ status: "todo", dueDate: "2026-12-01", assigneeId: "other" }),
      task({ status: "todo", dueDate: "2026-12-01", archivedAt: now }),
    ]
    expect(taskSeries(scopeTasks(all, { id: ME, seeAll: true }), weeks).points[7].due).toBe(2)
    expect(taskSeries(scopeTasks(all, { id: ME, seeAll: false }), weeks).points[7].due).toBe(1)
  })
})

describe("submission series", () => {
  const weeks = weekBuckets(now, long)
  const deliverables = [
    { id: "a", dueAt: d("2026-12-02T15:59:00Z"), assignees: [ME, "x", "y"] },
    { id: "b", dueAt: d("2026-11-25T15:59:00Z"), assignees: ["x"] },
  ]
  const subs = [
    { deliverableId: "a", submitterId: ME, firstAt: d("2026-11-30T05:00:00Z") },
    { deliverableId: "a", submitterId: "x", firstAt: d("2026-11-24T05:00:00Z") },
    { deliverableId: "b", submitterId: "y", firstAt: null },
  ]
  it("due counts deliverable × assignee; received uses the first version's time", () => {
    const s = submissionSeries(deliverables, subs, weeks, { id: ME, seeAll: true })
    expect(s.points[7]).toMatchObject({ due: 3, done: 1 })
    expect(s.points[6]).toMatchObject({ due: 1, done: 1 })
  })
  it("Member sees only their own", () => {
    const s = submissionSeries(deliverables, subs, weeks, { id: ME, seeAll: false })
    expect(s.points[7]).toMatchObject({ due: 1, done: 1 })
    expect(s.points[6]).toMatchObject({ due: 0, done: 0 })
  })
  it("no deliverables → empty", () => {
    expect(submissionSeries([], [], weeks, { id: ME, seeAll: true }).empty).toBe(true)
  })
})

describe("status ring", () => {
  const tasks = [
    task({ status: "done" }),
    task({ status: "todo", dueDate: "2026-11-20" }), // overdue, not also To do
    task({ status: "in_progress", dueDate: "2026-11-29" }), // overdue
    task({ status: "for_review" }),
    task({ status: "in_progress", dueDate: "2026-11-30" }), // due today: not overdue
    task({ status: "todo" }),
    task({ status: "todo", archivedAt: now }),
  ]
  it("segments are mutually exclusive and add up to the total", () => {
    const c = statusCounts(tasks, today)
    expect(c).toMatchObject({
      done: 1,
      overdue: 2,
      for_review: 1,
      in_progress: 1,
      todo: 1,
      total: 6,
    })
    expect(c.done + c.overdue + c.for_review + c.in_progress + c.todo).toBe(c.total)
  })
  it("percent rounds like progressPercent; none when empty", () => {
    expect(statusCounts(tasks, today).percent).toBe(17)
    expect(statusCounts([], today).percent).toBeNull()
    expect(ringLabel(statusCounts(tasks, today))).toBe(
      "17% complete: 1 done, 2 overdue, 1 for review, 1 in progress, 1 to do",
    )
  })
})

describe("stat chips", () => {
  it("delta wording, direction and colour key", () => {
    expect(deltaChip(3, { upIsGood: false })).toEqual({
      icon: "up",
      tone: "danger",
      text: "3 vs last week",
      aria: "Up 3 from last week",
    })
    expect(deltaChip(-2, { upIsGood: false })).toMatchObject({ icon: "down", tone: "success" })
    expect(deltaChip(12, { upIsGood: true, points: true })).toEqual({
      icon: "up",
      tone: "success",
      text: "12 pts vs last week",
      aria: "Up 12 points from last week",
    })
    expect(deltaChip(0, { upIsGood: true })).toMatchObject({
      icon: "same",
      text: "Same as last week",
    })
    expect(deltaChip(Number.NaN, { upIsGood: true }).text).toBe("No data last week")
  })
  it("open tasks now vs open 7 days ago (openAt)", () => {
    const weekAgo = d("2026-11-20T00:00:00Z")
    const s = openStat(
      [
        task({ status: "todo" }), // open then and now
        task({ status: "todo", createdAt: d("2026-11-29T00:00:00Z") }), // new
        task({ status: "done", completedAt: d("2026-11-28T00:00:00Z"), createdAt: weekAgo }), // open then
        task({ status: "done", completedAt: d("2026-11-01T00:00:00Z") }), // done long ago
      ],
      now,
    )
    expect(s).toEqual({
      value: "2",
      period: "Now",
      chip: expect.objectContaining({ text: "Same as last week" }),
    })
  })
  it("no task existed 7 days ago → No data last week", () => {
    expect(openStat([task({ status: "todo", createdAt: now })], now).chip.text).toBe(
      "No data last week",
    )
    expect(openStat([], now)).toMatchObject({ value: "0", chip: { text: "No data last week" } })
  })
  it("overdue now vs overdue then", () => {
    const s = overdueStat(
      [
        task({ status: "todo", dueDate: "2026-11-27" }), // overdue now only
        task({ status: "todo", dueDate: "2026-11-10" }), // overdue both
        task({ status: "done", dueDate: "2026-11-10", completedAt: d("2026-11-26T00:00:00Z") }), // overdue then only
      ],
      now,
    )
    expect(s.value).toBe("2")
    expect(s.chip).toMatchObject({ icon: "same" })
  })
  it("on time: this week vs last full week in points", () => {
    const s = onTimeStat(
      [
        task({ status: "done", dueDate: "2026-11-30", completedAt: d("2026-11-30T02:00:00Z") }), // on time
        task({ status: "done", dueDate: "2026-11-24", completedAt: d("2026-11-24T03:00:00Z") }), // on time
        task({ status: "done", dueDate: "2026-11-23", completedAt: d("2026-11-25T03:00:00Z") }), // late
        task({ status: "done", completedAt: d("2026-11-25T03:00:00Z") }), // no due date: ignored
      ],
      now,
    )
    expect(s).toEqual({
      value: "100%",
      period: "This week",
      chip: expect.objectContaining({ text: "50 pts vs last week", tone: "success" }),
    })
  })
  it("on time with nothing finished → — and never NaN", () => {
    expect(onTimeStat([], now)).toEqual({
      value: "—",
      period: "No finished tasks yet",
      chip: expect.objectContaining({ text: "No data last week" }),
    })
    const lastOnly = onTimeStat(
      [task({ status: "done", dueDate: "2026-11-24", completedAt: d("2026-11-24T03:00:00Z") })],
      now,
    )
    expect(lastOnly.value).toBe("—")
    expect(lastOnly.chip.text).toBe("Last week: 100%")
    const thisOnly = onTimeStat(
      [task({ status: "done", dueDate: "2026-11-30", completedAt: d("2026-11-30T02:00:00Z") })],
      now,
    )
    expect(thisOnly.chip.text).toBe("No data last week")
  })
  it("to review: new this week (latest version since Monday)", () => {
    expect(
      reviewStat(
        [{ submittedAt: d("2026-11-29T17:00:00Z") }, { submittedAt: d("2026-11-29T15:00:00Z") }],
        now,
      ),
    ).toMatchObject({ value: "2", chip: { text: "1 new this week", tone: "muted" } })
    expect(reviewStat([], now).chip.text).toBe("None new this week")
  })
  it("thousands get commas", () => {
    const many = Array.from({ length: 1234 }, () => task({ status: "todo", createdAt: now }))
    expect(openStat(many, now).value).toBe("1,234")
  })
})

describe("my deliverables", () => {
  const due = (day: string) => d(`${day}T15:59:00Z`) // 11:59 PM Manila
  it("next 7 Manila days, to submit or revise; overdue counted apart", () => {
    const s = myDeliverablesStat(
      [
        { dueAt: due("2026-11-30"), status: "not_submitted" }, // today
        { dueAt: due("2026-12-06"), status: "needs_revision" }, // day 7
        { dueAt: due("2026-12-07"), status: "not_submitted" }, // day 8: out
        { dueAt: due("2026-12-02"), status: "submitted" },
        { dueAt: due("2026-12-03"), status: "approved" },
        { dueAt: due("2026-11-28"), status: "overdue" },
      ],
      now,
    )
    expect(s).toEqual({
      value: "2",
      period: "Next 7 days",
      chip: { icon: "alert", tone: "danger", text: "1 overdue", aria: "1 overdue" },
    })
    expect(myDeliverablesStat([], now).chip.text).toBe("None overdue")
  })
})

describe("attention split", () => {
  const item = (key: string, kind: AttentionItem["kind"] = "task"): AttentionItem => ({
    key,
    kind,
    title: key,
    context: "",
    action: "Open",
    href: "#",
    overdue: false,
    when: 0,
  })
  it("top 5 + rest; the rate item goes to the banner, never the list", () => {
    const items = [item("rate", "rate"), ...Array.from({ length: 7 }, (_, i) => item(`t${i}`))]
    const s = splitAttention(items)
    expect(s.shown.map((i) => i.key)).toEqual(["t0", "t1", "t2", "t3", "t4"])
    expect(s.rest.map((i) => i.key)).toEqual(["t5", "t6"])
    expect(s.total).toBe(7)
    expect(s.rate?.key).toBe("rate")
    expect(splitAttention([item("a")]).rate).toBeNull()
  })
})

describe("workload and chart helpers", () => {
  it("top 5 by open total, Unassigned last", () => {
    const bar = (key: string, total: number) => ({ key, name: key, total })
    const bars = [
      bar("a", 1),
      bar("b", 6),
      bar("unassigned", 2),
      bar("c", 4),
      bar("d", 4),
      bar("e", 0),
      bar("f", 3),
    ]
    expect(topWorkload(bars).map((b) => b.key)).toEqual(["b", "c", "d", "f", "a", "unassigned"])
  })
  it("on-time percent", () => {
    expect(onTimePercent({ onTime: 5, withDue: 6 })).toBe("83%")
    expect(onTimePercent({ onTime: 0, withDue: 0 })).toBe("—")
  })
  it("nice integer scale", () => {
    expect(niceScale(0)).toEqual({ top: 2, ticks: [0, 1, 2] })
    expect(niceScale(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] })
    expect(niceScale(7)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] })
    expect(niceScale(23)).toEqual({ top: 30, ticks: [0, 10, 20, 30] })
  })
  it("chart summary", () => {
    const s = taskSeries(
      [
        task({ status: "done", dueDate: "2026-11-24", completedAt: d("2026-11-24T03:00:00Z") }),
        task({ status: "todo", dueDate: "2026-12-01" }),
      ],
      weekBuckets(now, long),
    )
    expect(chartSummary(s, "tasks")).toBe(
      "Last 8 weeks: 2 tasks due, 1 completed; this week 1 due, 0 completed",
    )
  })
})

describe("coming up", () => {
  it("7 days only; the next meeting joins its day", () => {
    const groups = comingUp({
      groups: [
        {
          day: "2026-11-30",
          label: "Today",
          entries: [{ kind: "task", id: "1", number: 4, title: "Survey", day: "2026-11-30" }],
        },
        {
          day: "2026-12-10",
          label: "Dec 10",
          entries: [{ kind: "task", id: "2", number: 5, title: "Late", day: "2026-12-10" }],
        },
      ],
      meeting: {
        id: "m",
        title: "Weekly sync",
        startsAt: d("2026-12-02T07:00:00Z"),
        endsAt: d("2026-12-02T08:00:00Z"),
      },
      today,
      now,
    })
    expect(groups.map((g) => g.label)).toEqual(["Today", "Dec 2"])
    expect(groups[1].entries[0]).toMatchObject({ kind: "meeting", time: "3:00 PM" })
  })
  it("a meeting beyond 7 days is left out", () => {
    expect(
      comingUp({
        groups: [],
        meeting: {
          id: "m",
          title: "x",
          startsAt: d("2026-12-20T07:00:00Z"),
          endsAt: d("2026-12-20T08:00:00Z"),
        },
        today,
        now,
      }),
    ).toEqual([])
  })
})

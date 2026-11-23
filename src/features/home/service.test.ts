import { describe, expect, it } from "vitest"
import { manilaWeekRange } from "@/lib/format"
import {
  activityText,
  attentionItems,
  calendarCard,
  canSeeActivity,
  chatCard,
  dueThisWeek,
  type HomeTask,
  insightsCard,
  teamCard,
  upcoming,
  workCard,
} from "./service"

const today = "2026-09-17"
const now = new Date("2026-09-17T04:00:00Z") // 12 PM Manila, Thursday
const ME = "ana"
const t = (
  n: number,
  status: HomeTask["status"],
  dueDate: string | null,
  assigneeId: string | null = null,
): HomeTask => ({
  id: `t${n}`,
  number: n,
  title: `Task ${n}`,
  status,
  dueDate,
  assigneeId,
})
const tasks = [
  t(1, "todo", "2026-09-10", ME), // overdue, mine
  t(2, "in_progress", "2026-09-15", "ben"), // overdue, not mine
  t(3, "for_review", "2026-09-25", ME),
  t(4, "todo", "2026-09-19", ME), // due within 3 days
  t(5, "todo", "2026-09-30", ME), // later
  t(6, "done", "2026-09-01", ME), // done, ignored
]
const reviews = [
  {
    submissionId: "s1",
    deliverableId: "d1",
    deliverableTitle: "Chapter 2 draft",
    submitterName: "Ana Reyes",
    submittedAt: new Date("2026-09-16T00:00:00Z"),
  },
]
const mine = [
  {
    id: "d1",
    title: "Chapter 2 draft",
    dueAt: new Date("2026-09-12T15:59:00Z"),
    status: "overdue" as const,
  },
  {
    id: "d2",
    title: "Survey",
    dueAt: new Date("2026-09-20T15:59:00Z"),
    status: "not_submitted" as const,
  },
  {
    id: "d3",
    title: "Far away",
    dueAt: new Date("2026-10-30T15:59:00Z"),
    status: "not_submitted" as const,
  },
  {
    id: "d4",
    title: "Slides",
    dueAt: new Date("2026-09-25T15:59:00Z"),
    status: "needs_revision" as const,
  },
]
const base = { viewerId: ME, projectId: "p", tasks, reviews, mine, today, now }

describe("attention list per role", () => {
  it("leader: overdue tasks, For review tasks, submissions to review; overdue first", () => {
    const items = attentionItems({ ...base, role: "leader" })
    expect(items.map((i) => `${i.kind}:${i.action}`)).toEqual([
      "task:Open", // #1 Sep 10
      "task:Open", // #2 Sep 15
      "review_submission:Review", // submitted Sep 16
      "review_task:Review", // #3 due Sep 25
    ])
    expect(items[0].context).toBe("Overdue · Sep 10")
    expect(items[2].context).toBe("Ana Reyes · Chapter 2 draft")
  })
  it("adviser: submissions to review + overdue tasks (Open)", () => {
    const items = attentionItems({ ...base, role: "adviser" })
    expect(items.map((i) => i.key)).toEqual(["task-t1", "task-t2", "sub-s1"])
    expect(items.every((i) => i.action === "Open" || i.action === "Review")).toBe(true)
  })
  it("member: own overdue, own due ≤3 days, deliverables to submit (≤7 days or overdue), revisions", () => {
    const items = attentionItems({ ...base, role: "member" })
    expect(items.map((i) => i.key)).toEqual([
      "task-t1",
      "submit-d1",
      "task-t4",
      "submit-d2",
      "revise-d4",
    ])
    expect(items.find((i) => i.key === "submit-d1")?.context).toBe("Overdue · Sep 12")
  })
  it("empty project → nothing", () => {
    expect(attentionItems({ ...base, role: "leader", tasks: [], reviews: [], mine: [] })).toEqual(
      [],
    )
  })
  it("caps at 10", () => {
    const many = Array.from({ length: 15 }, (_, i) => t(100 + i, "todo", "2026-09-01"))
    expect(attentionItems({ ...base, role: "leader", tasks: many, reviews: [] })).toHaveLength(10)
  })
})

describe("due this week (Manila Mon–Sun)", () => {
  it("member counts own; others count all; done excluded", () => {
    const week = manilaWeekRange(now) // Sep 14–20
    expect(week.startDay).toBe("2026-09-14")
    expect(dueThisWeek(tasks, week, "member", ME)).toBe(1) // #4 (Sep 19); #1 is Sep 10
    expect(dueThisWeek(tasks, week, "leader", ME)).toBe(2) // #2 Sep 15, #4 Sep 19
  })
  it("Monday boundary", () => {
    const sunday = manilaWeekRange(new Date("2026-09-20T15:59:00Z"))
    const monday = manilaWeekRange(new Date("2026-09-20T16:00:00Z"))
    const x = [t(1, "todo", "2026-09-21")]
    expect(dueThisWeek(x, sunday, "leader", ME)).toBe(0)
    expect(dueThisWeek(x, monday, "leader", ME)).toBe(1)
  })
})

describe("upcoming", () => {
  it("groups next 14 days as Today / Tomorrow / Sep 21", () => {
    const groups = upcoming(
      [
        t(1, "todo", "2026-09-17"),
        t(2, "todo", "2026-09-18"),
        t(3, "todo", "2026-09-21"),
        t(4, "todo", "2026-10-30"),
      ],
      [{ id: "d", title: "Ch2", dueAt: new Date("2026-09-17T15:59:00Z") }],
      today,
      now,
      "leader",
      ME,
    )
    expect(groups.map((g) => g.label)).toEqual(["Today", "Tomorrow", "Sep 21"])
    expect(groups[0].entries[0].kind).toBe("deliverable")
  })
})

describe("activity", () => {
  const e = {
    id: "a",
    actorName: "Prof. Maria Cruz",
    subjectName: "Ana Reyes",
    subjectUserId: "ana",
    payload: { title: "Chapter 2 draft", decision: "needs_revision" },
    createdAt: now,
  }
  it("review entries only for submitter, leaders, advisers", () => {
    const review = { type: "submission_reviewed" as const, subjectUserId: "ana" }
    expect(canSeeActivity(review, { id: "ana", role: "member" })).toBe(true)
    expect(canSeeActivity(review, { id: "ben", role: "member" })).toBe(false)
    expect(canSeeActivity(review, { id: "x", role: "adviser" })).toBe(true)
    expect(
      canSeeActivity({ type: "task_done", subjectUserId: null }, { id: "ben", role: "member" }),
    ).toBe(true)
  })
  it("wording", () => {
    expect(
      activityText({
        ...e,
        type: "submission_submitted",
        actorName: "Ana Reyes",
        payload: { title: "Chapter 2 draft", version: 1 },
      }),
    ).toBe("Ana Reyes submitted Chapter 2 draft")
    expect(activityText({ ...e, type: "submission_reviewed" })).toBe(
      "Prof. Maria Cruz asked Ana Reyes to revise Chapter 2 draft",
    )
    expect(
      activityText({
        ...e,
        type: "task_moved",
        actorName: "Ana Reyes",
        payload: { number: 12, title: "Survey", status: "in_progress" },
      }),
    ).toBe("Ana Reyes moved #12 Survey to In progress")
  })
  it("deadline moved (visible to everyone; year only when it differs)", () => {
    const moved = {
      ...e,
      type: "deadline_moved" as const,
      actorName: "Carlo Mendoza",
      subjectName: null,
      subjectUserId: null,
      payload: { title: "Chapter 2 draft", from: "2026-09-17", to: "2026-09-25" },
    }
    expect(activityText(moved)).toBe("Carlo Mendoza moved Chapter 2 draft to Sep 25")
    expect(activityText({ ...moved, payload: { ...moved.payload, to: "2027-01-04" } })).toBe(
      "Carlo Mendoza moved Chapter 2 draft to Jan 4, 2027",
    )
    expect(canSeeActivity(moved, { id: "ben", role: "member" })).toBe(true)
  })
})

describe("attention: rate your teammates", () => {
  const base = {
    viewerId: "u1",
    projectId: "p1",
    tasks: [],
    reviews: [],
    mine: [],
    today: "2026-11-21",
    now: new Date("2026-11-21T02:00:00Z"),
  }
  it("shows one Rate item only when the viewer has unrated teammates", () => {
    const rate = { title: "Rate your teammates", context: "Midterm peer evaluation", when: 1 }
    const items = attentionItems({ ...base, role: "member", rate })
    expect(items).toEqual([
      expect.objectContaining({
        kind: "rate",
        title: "Rate your teammates",
        context: "Midterm peer evaluation",
        action: "Rate",
        href: "/p/p1/insights/rate",
        overdue: false,
      }),
    ])
    expect(attentionItems({ ...base, role: "member", rate: null })).toEqual([])
    expect(attentionItems({ ...base, role: "leader" })).toEqual([])
  })
})

describe("Home cards", () => {
  const now = new Date("2026-11-23T04:00:00Z") // Mon Nov 23, 12:00 PM Manila
  const today = "2026-11-23"
  const ME = "me"
  const t = (number: number, over: Partial<HomeTask> = {}): HomeTask => ({
    id: `t${number}`,
    number,
    title: `Task ${number}`,
    status: "todo",
    dueDate: null,
    assigneeId: "other",
    ...over,
  })
  const d = (id: string, dueAt: string, over: Record<string, unknown> = {}) => ({
    id,
    title: `Deliverable ${id}`,
    dueAt: new Date(dueAt),
    myStatus: null,
    assignedToMe: false,
    ...over,
  })
  const work = (o: Partial<Parameters<typeof workCard>[0]>) =>
    workCard({
      role: "leader",
      viewerId: ME,
      projectId: "p",
      tasks: [],
      reviews: [],
      deliverables: [],
      today,
      now,
      canCreateTask: true,
      ...o,
    })

  it("Work, Leader: open/overdue, for review, submissions to review, next; zeros dropped", () => {
    const c = work({
      tasks: [
        t(1, { dueDate: "2026-11-20" }),
        t(2, { status: "for_review" }),
        t(6, { dueDate: "2026-11-24", title: "Write Chapter 4" }),
        t(7, { status: "done" }),
      ],
      reviews: [
        {
          submissionId: "s",
          deliverableId: "d",
          deliverableTitle: "x",
          submitterName: "Ana",
          submittedAt: now,
        },
      ],
    })
    expect(c.lines).toEqual([
      "3 open tasks · 1 overdue",
      "1 for review",
      "1 submission to review",
      "Next: #6 Write Chapter 4 · tomorrow",
    ])
    expect(work({ tasks: [t(1)] }).lines).toEqual(["1 open task"])
  })

  it("Work, empty project: Leader gets a first step; Adviser and archived don't", () => {
    expect(work({})).toEqual({
      lines: [],
      empty: "Add your first task.",
      action: { label: "New task", href: "/p/p/tasks?new=1" },
    })
    expect(work({ role: "adviser" })).toMatchObject({ empty: "Nothing here yet.", action: null })
    expect(work({ canCreateTask: false })).toMatchObject({
      empty: "Nothing here yet.",
      action: null,
    })
  })

  it("Work, Member: only their own tasks and deliverables; caught up; nothing yet", () => {
    const tasks = [
      t(1, { dueDate: "2026-11-20" }), // someone else's overdue task: never counted
      t(2, { assigneeId: ME, dueDate: "2026-11-21" }),
      t(3, { assigneeId: ME }),
    ]
    const deliverables = [
      d("a", "2026-11-29T15:59:00Z", { assignedToMe: true, myStatus: "not_submitted" }),
      d("b", "2026-11-25T15:59:00Z", { assignedToMe: true, myStatus: "submitted" }),
    ]
    expect(work({ role: "member", tasks, deliverables }).lines).toEqual([
      "2 open tasks · 1 overdue",
      "1 deliverable to submit",
      "Next: Deliverable a · Nov 29",
    ])
    expect(work({ role: "member", tasks: [t(1)], deliverables: [] })).toMatchObject({
      empty: "You're all caught up.",
    })
    expect(work({ role: "member" })).toMatchObject({ empty: "Nothing here yet.", action: null })
  })

  it("Calendar: today/tomorrow (max 3 + more), meeting within 7 days, phase; empty text", () => {
    const groups = upcoming(
      [
        t(6, { dueDate: today, title: "Write Chapter 4" }),
        t(7, { dueDate: today }),
        t(8, { dueDate: "2026-11-24" }),
        t(9, { dueDate: "2026-11-24" }),
        t(10, { dueDate: "2026-11-30" }),
      ],
      [],
      today,
      now,
      "leader",
      ME,
    )
    const c = calendarCard({
      groups,
      meeting: { title: "Chapter 3 planning", startsAt: new Date("2026-11-26T08:00:00Z") },
      phase: { name: "Data gathering", endDate: "2026-12-05" },
      today,
      now,
    })
    expect(c.lines).toEqual([
      "Today: #6 Write Chapter 4",
      "Today: #7 Task 7",
      "Tomorrow: #8 Task 8",
      "+1 more",
      "Next meeting: Thu 4:00 PM · Chapter 3 planning",
      "Phase: Data gathering · until Dec 5",
    ])
    const far = { title: "Later", startsAt: new Date("2026-12-10T08:00:00Z") }
    expect(calendarCard({ groups: [], meeting: far, phase: null, today, now })).toMatchObject({
      lines: [],
      empty: "Nothing scheduled this week.",
    })
  })

  it("Chat: unread + one-line preview with mention names; removed; empty", () => {
    const last = {
      authorId: "a",
      authorName: "Ana",
      body: "uploaded @{11111111-1111-4111-8111-111111111111}'s\nch2",
      removedAt: null,
      removedById: null,
    }
    const names = { "11111111-1111-4111-8111-111111111111": "Ben" }
    expect(chatCard({ unread: 3, last, names }).lines).toEqual([
      "3 unread",
      "Ana: uploaded @Ben's ch2",
    ])
    expect(
      chatCard({ unread: 0, last: { ...last, removedAt: now, removedById: "leader" }, names })
        .lines,
    ).toEqual(["All caught up", "Ana: Removed by a Leader"])
    expect(chatCard({ unread: 0, last: null, names })).toMatchObject({ empty: "No messages yet." })
  })

  it("Insights: team numbers for Leaders; Members only their own row", () => {
    const row = (done: number, withDue: number, onTime: number, overdue: number) => ({
      c: { done, withDue, onTime, overdue },
    })
    expect(
      insightsCard({
        role: "leader",
        empty: false,
        rows: [row(5, 5, 4, 0), row(4, 6, 5, 2), row(0, 0, 0, 1)],
        percentDone: 45,
        peerOpen: { done: 3, total: 5 },
      }).lines,
    ).toEqual([
      "45% of tasks done",
      "9/11 on time (30 days)",
      "2 people with overdue work",
      "Peer evaluation open · 3 of 5 done",
    ])
    expect(
      insightsCard({
        role: "member",
        empty: false,
        rows: [row(5, 5, 4, 0)],
        percentDone: 45,
        peerOpen: { done: 2, total: 4 },
      }).lines,
    ).toEqual(["5 done · 4/5 on time (30 days)", "Peer evaluation open · you rated 2 of 4"])
    expect(
      insightsCard({ role: "adviser", empty: true, rows: [], percentDone: null, peerOpen: null }),
    ).toMatchObject({ empty: "Insights appear once tasks and deliverables are assigned." })
  })

  it("Team: Leader mix and invite switch; first step when alone; others see Leaders", () => {
    const members = [
      { name: "Carlo", role: "leader" as const },
      { name: "Ana", role: "member" as const },
      { name: "Ben", role: "member" as const },
      { name: "Prof. Cruz", role: "adviser" as const },
    ]
    const base = { inviteEnabled: true, demo: false, writable: true, inviteUrl: "https://x/join/K" }
    expect(teamCard({ role: "leader", members, ...base }).lines).toEqual([
      "4 members · 1 Leader, 2 Members, 1 Adviser",
      "Invite link on",
    ])
    expect(teamCard({ role: "leader", members: members.slice(0, 1), ...base })).toEqual({
      lines: [],
      empty: "Invite your group.",
      action: { label: "Copy invite link", href: "https://x/join/K" },
    })
    expect(
      teamCard({ role: "leader", members: members.slice(0, 1), ...base, demo: true }).lines,
    ).toEqual(["1 member · 1 Leader", "Invites are off in the demo."])
    expect(teamCard({ role: "member", members, ...base }).lines).toEqual([
      "4 members",
      "Leader: Carlo",
    ])
  })
})

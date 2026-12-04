import { describe, expect, it } from "vitest"
import { activityText, attentionItems, canSeeActivity, type HomeTask, upcoming } from "./service"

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
  it("no cap (Home shows 5, the rest behind See all)", () => {
    const many = Array.from({ length: 15 }, (_, i) => t(100 + i, "todo", "2026-09-01"))
    expect(attentionItems({ ...base, role: "leader", tasks: many, reviews: [] })).toHaveLength(15)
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

describe("attention: pick your free times", () => {
  const now = new Date("2026-12-04T02:00:00Z")
  const base = {
    viewerId: "u1",
    projectId: "p1",
    tasks: [],
    reviews: [],
    mine: [],
    today: "2026-12-04",
    now,
  }
  const options = [
    { startsAt: new Date("2026-12-11T05:00:00Z") },
    { startsAt: new Date("2026-12-10T07:00:00Z") },
  ]
  it("one Answer item per proposal, for every role", () => {
    for (const role of ["leader", "member", "adviser"] as const) {
      const items = attentionItems({
        ...base,
        role,
        proposals: [{ id: "pr1", title: "Defense prep", options }],
      })
      expect(items).toEqual([
        expect.objectContaining({
          kind: "answer",
          title: "Pick your free times: Defense prep",
          context: "2 options · Dec 10–11",
          action: "Answer",
          href: "/p/p1/meetings/proposals/pr1",
          overdue: false,
          when: options[1].startsAt.getTime(),
        }),
      ])
    }
  })
})

import { describe, expect, it } from "vitest"
import { manilaDateTime } from "@/lib/format"
import {
  badgeLabel,
  bellLabel,
  deliverableAssignRecipients,
  type DueDeliverable,
  dueReminders,
  type DueTask,
  groupByDay,
  kindTone,
  leaderRecipients,
  meetingChange,
  meetingRecipients,
  notificationHref,
  notificationText,
  type NotificationView,
  reviewRecipient,
  type BellRisk,
  riskHighRows,
  shouldRunDueCheck,
  submissionReceivedRecipients,
  taskAssignRecipient,
} from "./service"

const ME = "ana"
const P = "p1"
const task = (dueDate: string | null, extra: Partial<DueTask> = {}): DueTask => ({
  id: "t6",
  projectId: P,
  number: 6,
  title: "Write Chapter 4",
  status: "todo",
  dueDate,
  ...extra,
})
const deliv = (dueAt: Date, submitted = false): DueDeliverable => ({
  id: "d2",
  projectId: P,
  title: "Chapter 2 draft",
  dueAt,
  submitted,
})
const run = (now: Date, tasks: DueTask[] = [], deliverables: DueDeliverable[] = []) =>
  dueReminders({ userId: ME, tasks, deliverables, now })

describe("task due reminders (Manila days)", () => {
  it("23:59 Manila on Nov 21: a task due Nov 22 is due tomorrow", () => {
    const now = manilaDateTime("2026-11-21", "23:59")
    const [r] = run(now, [task("2026-11-22")])
    expect(r.kind).toBe("task_due_soon")
    expect(r.dedupeKey).toBe("task_due_soon:t6:2026-11-22")
    expect(r.payload).toEqual({ number: 6, title: "Write Chapter 4", dueDate: "2026-11-22" })
  })
  it("00:01 Manila on Nov 22: the same task is due today, so nothing", () => {
    expect(run(manilaDateTime("2026-11-22", "00:01"), [task("2026-11-22")])).toEqual([])
  })
  it("overdue once: the key holds the due date, not today", () => {
    const a = run(manilaDateTime("2026-11-21", "09:00"), [task("2026-11-20")])
    const b = run(manilaDateTime("2026-11-22", "09:00"), [task("2026-11-20")])
    expect(a[0].kind).toBe("task_overdue")
    expect(a[0].dedupeKey).toBe(b[0].dedupeKey)
  })
  it("a moved due date yields a new key", () => {
    const now = manilaDateTime("2026-11-21", "09:00")
    expect(run(now, [task("2026-11-22")])[0].dedupeKey).not.toBe(
      run(now, [task("2026-11-20")])[0].dedupeKey,
    )
  })
  it("done, undated, far-future and old backlog tasks get nothing", () => {
    const now = manilaDateTime("2026-11-21", "09:00")
    expect(
      run(now, [
        task("2026-11-22", { status: "done" }),
        task(null),
        task("2026-11-25"),
        task("2026-11-06"),
      ]),
    ).toEqual([])
    expect(run(now, [task("2026-11-07")])).toHaveLength(1)
  })
})

describe("deliverable due reminders", () => {
  const due = manilaDateTime("2026-11-23", "23:59")
  it("within 48 h of an 11:59 PM deadline: due soon", () => {
    const [r] = run(manilaDateTime("2026-11-21", "23:59"), [], [deliv(due)])
    expect(r.kind).toBe("deliverable_due_soon")
    expect(r.dedupeKey).toBe(`deliverable_due_soon:d2:${due.getTime()}`)
  })
  it("one minute outside 48 h: nothing", () => {
    expect(run(manilaDateTime("2026-11-21", "23:58"), [], [deliv(due)])).toEqual([])
  })
  it("past the deadline: overdue, same key on later days", () => {
    const a = run(manilaDateTime("2026-11-24", "00:00"), [], [deliv(due)])
    const b = run(manilaDateTime("2026-11-26", "08:00"), [], [deliv(due)])
    expect(a[0].kind).toBe("deliverable_overdue")
    expect(a[0].dedupeKey).toBe(b[0].dedupeKey)
  })
  it("submitted deliverables (any status) are excluded", () => {
    expect(run(manilaDateTime("2026-11-23", "08:00"), [], [deliv(due, true)])).toEqual([])
  })
})

describe("once-per-day check", () => {
  it("runs when never run or last run before today", () => {
    expect(shouldRunDueCheck(null, "2026-11-22")).toBe(true)
    expect(shouldRunDueCheck("2026-11-21", "2026-11-22")).toBe(true)
    expect(shouldRunDueCheck("2026-11-22", "2026-11-22")).toBe(false)
  })
})

describe("recipients", () => {
  it("task: new assignee only, never the actor or an unchanged/cleared assignee", () => {
    expect(taskAssignRecipient("carlo", null, "ana")).toBe("ana")
    expect(taskAssignRecipient("carlo", "ben", "ana")).toBe("ana")
    expect(taskAssignRecipient("ana", null, "ana")).toBeNull()
    expect(taskAssignRecipient("carlo", "ana", "ana")).toBeNull()
    expect(taskAssignRecipient("carlo", "ana", null)).toBeNull()
  })
  it("deliverable: only newly added people, minus the actor", () => {
    expect(deliverableAssignRecipients([], ["ana", "ben", "carlo"], "carlo")).toEqual([
      "ana",
      "ben",
    ])
    expect(deliverableAssignRecipients(["ana"], ["ana", "ben"], "carlo")).toEqual(["ben"])
    expect(deliverableAssignRecipients(["ana", "ben"], ["ana"], "carlo")).toEqual([])
  })
  it("submitted: Leaders and Advisers except the submitter", () => {
    const members = [
      { userId: "carlo", role: "leader" as const },
      { userId: "ana", role: "leader" as const },
      { userId: "ben", role: "member" as const },
      { userId: "cruz", role: "adviser" as const },
    ]
    expect(submissionReceivedRecipients(members, "ana")).toEqual(["carlo", "cruz"])
  })
  it("review: the submitter only", () => {
    expect(reviewRecipient("ana", "cruz")).toBe("ana")
    expect(reviewRecipient("carlo", "carlo")).toBeNull()
  })
})

describe("text per kind", () => {
  const now = manilaDateTime("2026-11-22", "10:00")
  const v = (kind: NotificationView["kind"], payload: NotificationView["payload"]) =>
    notificationText(
      {
        kind,
        projectId: P,
        taskId: null,
        deliverableId: "d2",
        actorId: "x",
        actorName: kind.startsWith("submission_")
          ? kind === "submission_received"
            ? "Ana Reyes"
            : "Prof. Maria Cruz"
          : "Carlo Mendoza",
        payload,
      },
      now,
    )
  const ch2 = { title: "Chapter 2 draft" }
  it("matches the spec strings", () => {
    expect(v("task_due_soon", { number: 6, title: "Write Chapter 4" })).toBe(
      "#6 Write Chapter 4 is due tomorrow",
    )
    expect(v("task_overdue", { number: 6, title: "Write Chapter 4", dueDate: "2026-11-20" })).toBe(
      "#6 Write Chapter 4 is overdue (due Nov 20)",
    )
    expect(
      v("deliverable_due_soon", {
        ...ch2,
        dueAt: manilaDateTime("2026-11-23", "23:59").getTime(),
      }),
    ).toBe("Chapter 2 draft is due Mon, Nov 23, 11:59 PM")
    expect(v("deliverable_overdue", ch2)).toBe("Chapter 2 draft is past its deadline")
    expect(v("task_assigned", { number: 12, title: "Survey consent forms" })).toBe(
      "Carlo Mendoza assigned you #12 Survey consent forms",
    )
    expect(
      v("deliverable_assigned", {
        title: "Chapter 3 draft",
        dueAt: manilaDateTime("2026-12-05", "23:59").getTime(),
      }),
    ).toBe("Carlo Mendoza added a deliverable for you: Chapter 3 draft, due Dec 5")
    expect(v("submission_received", { ...ch2, version: 2 })).toBe(
      "Ana Reyes submitted Chapter 2 draft (version 2)",
    )
    expect(v("submission_received", { ...ch2, version: 1 })).toBe(
      "Ana Reyes submitted Chapter 2 draft",
    )
    expect(v("submission_approved", ch2)).toBe("Prof. Maria Cruz approved Chapter 2 draft")
    expect(v("submission_needs_revision", ch2)).toBe(
      "Prof. Maria Cruz asked for revisions on Chapter 2 draft",
    )
  })
  it("keeps long titles whole (the UI clamps) and falls back to 'Someone'", () => {
    const long = "x".repeat(120)
    const text = notificationText(
      {
        kind: "task_assigned",
        projectId: P,
        taskId: null,
        deliverableId: null,
        actorId: null,
        actorName: null,
        payload: { number: 9, title: long },
      },
      now,
    )
    expect(text).toBe(`Someone assigned you #9 ${long}`)
  })
  it("tones: overdue kinds are danger, never colour alone (each has its own icon)", () => {
    expect(kindTone("task_overdue")).toBe("overdue")
    expect(kindTone("deliverable_due_soon")).toBe("soon")
    expect(kindTone("submission_needs_revision")).toBe("revise")
  })
})

describe("links", () => {
  const base = {
    projectId: P,
    taskId: "t",
    deliverableId: "d2",
    actorId: "ana",
    actorName: "Ana Reyes",
  }
  it("task kinds open the task panel; submitted opens the submitter's review", () => {
    expect(notificationHref({ ...base, kind: "task_assigned", payload: { number: 12 } })).toBe(
      "/p/p1/tasks?task=12",
    )
    expect(notificationHref({ ...base, kind: "submission_received", payload: {} })).toBe(
      "/p/p1/submissions/d2?person=ana",
    )
    expect(notificationHref({ ...base, kind: "submission_approved", payload: {} })).toBe(
      "/p/p1/submissions/d2",
    )
  })
})

describe("panel grouping and badge", () => {
  it("groups by Manila day", () => {
    const now = manilaDateTime("2026-11-22", "00:30")
    const rows = [
      { id: "a", createdAt: manilaDateTime("2026-11-22", "00:10") },
      { id: "b", createdAt: manilaDateTime("2026-11-21", "23:50") },
      { id: "c", createdAt: manilaDateTime("2026-11-20", "12:00") },
    ]
    expect(groupByDay(rows, now).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["Today", ["a"]],
      ["Yesterday", ["b"]],
      ["Earlier", ["c"]],
    ])
    expect(groupByDay([rows[2]], now).map((g) => g.label)).toEqual(["Earlier"])
  })
  it("badge none / 1–9 / 9+", () => {
    expect(badgeLabel(0)).toBeNull()
    expect(badgeLabel(3)).toBe("3")
    expect(badgeLabel(9)).toBe("9")
    expect(badgeLabel(12)).toBe("9+")
    expect(bellLabel(3)).toBe("Notifications, 3 unread")
    expect(bellLabel(0)).toBe("Notifications")
  })
})

describe("meeting notifications", () => {
  const now = manilaDateTime("2026-11-23", "09:00")
  const starts = manilaDateTime("2026-11-26", "16:00")
  const view = (
    kind: NotificationView["kind"],
    payload: NotificationView["payload"],
  ): NotificationView => ({
    kind,
    projectId: P,
    taskId: null,
    deliverableId: null,
    meetingId: "m1",
    actorId: "carlo",
    actorName: "Carlo Mendoza",
    payload,
  })
  const t = { title: "Chapter 3 planning", startsAt: starts.getTime() }
  it("texts for the four kinds", () => {
    expect(notificationText(view("meeting_scheduled", t), now)).toBe(
      "Carlo Mendoza scheduled Chapter 3 planning for Thu, Nov 26, 4:00 PM",
    )
    expect(
      notificationText(
        view("meeting_changed", {
          ...t,
          startsAt: manilaDateTime("2026-11-27", "16:00").getTime(),
          change: "time",
        }),
        now,
      ),
    ).toBe("Chapter 3 planning moved to Fri, Nov 27, 4:00 PM")
    expect(notificationText(view("meeting_changed", { ...t, change: "place" }), now)).toBe(
      "Chapter 3 planning has a new place or link",
    )
    expect(notificationText(view("meeting_cancelled", t), now)).toBe(
      "Chapter 3 planning was cancelled",
    )
    expect(notificationText(view("meeting_today", t), now)).toBe(
      "Chapter 3 planning is today at 4:00 PM",
    )
  })
  it("tone and link go to the meeting page", () => {
    expect(kindTone("meeting_today")).toBe("meeting")
    expect(notificationHref(view("meeting_scheduled", t))).toBe(`/p/${P}/meetings/m1`)
  })
  it("proposal and can't-attend texts (never a reason)", () => {
    const p = { title: "Defense prep", proposalId: "pr1" }
    expect(notificationText(view("meeting_proposed", p), now)).toBe(
      "Carlo Mendoza proposed times for Defense prep. Mark when you're busy",
    )
    expect(notificationText(view("meeting_proposal_changed", p), now)).toBe(
      "New times for Defense prep",
    )
    expect(
      notificationText(
        { ...view("meeting_cant_attend", { title: "Weekly sync" }), actorName: "Ana Reyes" },
        now,
      ),
    ).toBe("Ana Reyes can't attend Weekly sync")
    expect(kindTone("meeting_proposed")).toBe("meeting")
    expect(kindTone("meeting_cant_attend")).toBe("meeting")
  })
  it("proposal bells open the proposal; can't-attend opens the meeting", () => {
    expect(notificationHref(view("meeting_proposed", { proposalId: "pr1" }))).toBe(
      `/p/${P}/meetings/proposals/pr1`,
    )
    expect(notificationHref(view("meeting_proposal_changed", {}))).toBe(`/p/${P}/meetings`)
    expect(notificationHref(view("meeting_cant_attend", {}))).toBe(`/p/${P}/meetings/m1`)
  })
  it("can't-attend goes to active Leaders except the sender", () => {
    expect(
      leaderRecipients(
        [
          { userId: "carlo", role: "leader" },
          { userId: "lia", role: "leader" },
          { userId: "ana", role: "member" },
          { userId: "prof", role: "adviser" },
        ],
        "carlo",
      ),
    ).toEqual(["lia"])
  })
  it("recipients: every active member except the actor", () => {
    expect(
      meetingRecipients(
        [{ userId: "carlo" }, { userId: "ana" }, { userId: "cruz" }, { userId: "ana" }],
        "carlo",
      ),
    ).toEqual(["ana", "cruz"])
  })
  it("what changed: time wins, then place/link, title-only edits are silent", () => {
    const base = {
      startsAt: starts,
      endsAt: new Date(starts.getTime() + 3_600_000),
      location: "Room 304",
      meetingUrl: null,
    }
    expect(meetingChange(base, { ...base, startsAt: new Date(starts.getTime() + 1) })).toBe("time")
    expect(meetingChange(base, { ...base, location: "Room 305", startsAt: base.startsAt })).toBe(
      "place",
    )
    expect(meetingChange(base, { ...base, meetingUrl: "https://meet.google.com/x" })).toBe("place")
    expect(meetingChange(base, { ...base })).toBeNull()
  })
  it("lazy 'today' once per meeting per Manila day, only until it ends", () => {
    const m = {
      id: "m1",
      projectId: P,
      title: "Chapter 3 planning",
      startsAt: starts,
      endsAt: new Date(starts.getTime() + 3_600_000),
    }
    const on = (when: Date) =>
      dueReminders({ userId: ME, tasks: [], deliverables: [], meetings: [m], now: when })
    expect(on(now)).toEqual([])
    const day = on(manilaDateTime("2026-11-26", "00:05"))
    expect(day).toHaveLength(1)
    expect(day[0]).toMatchObject({
      kind: "meeting_today",
      meetingId: "m1",
      dedupeKey: "meeting_today:m1:2026-11-26",
    })
    expect(on(manilaDateTime("2026-11-26", "17:00"))).toEqual([])
  })
})

describe("chat mentions", () => {
  const view = (payload: NotificationView["payload"]): NotificationView => ({
    kind: "chat_mention",
    projectId: P,
    taskId: null,
    deliverableId: null,
    actorId: "carlo",
    actorName: "Carlo",
    payload,
  })
  it("text names the person and the project, never the message", () => {
    expect(notificationText(view({ title: "Thesis Group 3", messageId: "m9" }))).toBe(
      "Carlo mentioned you in Thesis Group 3 chat",
    )
    expect(kindTone("chat_mention")).toBe("mention")
  })
  it("opens the chat at the message", () => {
    expect(notificationHref(view({ title: "T", messageId: "m9" }))).toBe("/p/p1/chat?m=m9")
    expect(notificationHref(view({ title: "T" }))).toBe("/p/p1/chat")
  })
})

describe("new_sign_in bell item", () => {
  const view = {
    kind: "new_sign_in" as const,
    projectId: null,
    taskId: null,
    deliverableId: null,
    actorId: null,
    actorName: null,
    payload: { device: "Safari on iPhone" },
    createdAt: new Date("2026-12-05T07:42:00Z"),
  }
  it("text and link", () => {
    expect(notificationText(view)).toBe(
      "New sign-in: Safari on iPhone · Dec 5, 2026, 3:42 PM. Not you? Review where you're signed in.",
    )
    expect(notificationHref(view)).toBe("/account#signed-in")
  })
})

describe("risk bell (risk_high)", () => {
  const high: BellRisk = {
    kind: "task",
    id: "t12",
    key: "task:t12",
    number: 12,
    title: "Write Chapter 2",
    dueDate: "2026-12-07",
    level: "high",
    assigneeId: "ana",
    assigneeName: "Ana",
    reason: "Due in 2 days, still To do",
  }
  const medium: BellRisk = { ...high, id: "t13", key: "task:t13", number: 13, level: "medium" }
  const rows = (o: Partial<Parameters<typeof riskHighRows>[0]> = {}) =>
    riskHighRows({
      userId: "carlo",
      role: "leader",
      projectId: "p1",
      risks: [high, medium],
      dismissed: new Set(),
      ...o,
    })

  it("first High → one bell with a key per item and due date; Medium never rings", () => {
    const r = rows()
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({
      userId: "carlo",
      kind: "risk_high",
      taskId: "t12",
      dedupeKey: "risk_high:t12:2026-12-07",
    })
  })

  it("same item and due date → same key (the unique index keeps one); moved due → new key", () => {
    expect(rows()[0].dedupeKey).toBe(rows()[0].dedupeKey)
    const moved = rows({ risks: [{ ...high, dueDate: "2026-12-09" }] })
    expect(moved[0].dedupeKey).toBe("risk_high:t12:2026-12-09")
  })

  it("dismissed today → none; Adviser → none", () => {
    expect(rows({ dismissed: new Set(["task:t12"]) })).toEqual([])
    expect(rows({ role: "adviser", userId: "cruz" })).toEqual([])
  })

  it("Members only for their own tasks", () => {
    expect(rows({ role: "member", userId: "benz" })).toEqual([])
    expect(rows({ role: "member", userId: "ana" })).toHaveLength(1)
  })

  it("text: assignee's copy vs Leaders' copy with the name; opens the task", () => {
    const [mine] = rows({ role: "member", userId: "ana" })
    const [lead] = rows()
    const view = (r: typeof lead) => ({
      ...r,
      id: "n1",
      actorId: null,
      actorName: null,
      projectId: "p1",
      readAt: null,
      createdAt: new Date(),
      taskId: r.taskId ?? null,
      deliverableId: r.deliverableId ?? null,
      submissionId: null,
      meetingId: null,
    })
    expect(notificationText(view(mine) as never)).toBe(
      "#12 Write Chapter 2 is at high risk: due in 2 days, still To do.",
    )
    expect(notificationText(view(lead) as never)).toBe(
      "#12 Write Chapter 2 (Ana) is at high risk: due in 2 days, still To do.",
    )
    expect(notificationHref(view(lead) as never)).toBe("/p/p1/tasks?task=12")
    expect(kindTone("risk_high")).toBe("risk")
  })

  it("deliverables: Leaders only, open the deliverable", () => {
    const d: BellRisk = {
      ...high,
      kind: "deliverable",
      id: "d1",
      key: "deliverable:d1",
      number: null,
      title: "Chapter 2 draft",
      assigneeId: null,
      assigneeName: null,
      reason: "Due in 2 days, 1 of 4 submitted",
    }
    expect(rows({ risks: [d], role: "member", userId: "ana" })).toEqual([])
    const [r] = rows({ risks: [d] })
    expect(r.deliverableId).toBe("d1")
    expect(
      notificationHref({ ...r, projectId: "p1", taskId: null, payload: r.payload } as never),
    ).toBe("/p/p1/submissions/d1")
  })
})

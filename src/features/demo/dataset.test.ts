import { describe, expect, it } from "vitest"
import { computeRisks } from "@/features/copilot/risk"
import { manilaDay } from "@/lib/format"
import { buildDemoDataset, DEMO_PROJECT_NAME, DEMO_USERS } from "./dataset"

const users = { leader: "L", bea: "B", jomar: "J", liza: "Z", kristina: "K" }
function build(today = "2026-11-22") {
  let n = 0
  return buildDemoDataset({
    today,
    now: new Date(`${today}T04:00:00Z`), // noon in Manila
    projectId: "P",
    users,
    newId: () => `id-${++n}`,
  })
}

describe("demo dataset", () => {
  it("dates are relative to the given Manila day", () => {
    for (const today of ["2026-11-22", "2027-03-01"]) {
      const d = build(today)
      const open = d.tasks.filter((t) => t.status !== "done")
      expect(open.some((t) => t.dueDate === today)).toBe(true)
      expect(open.some((t) => t.dueDate && t.dueDate < today)).toBe(true) // overdue
      const tomorrow = new Date(`${today}T00:00:00Z`)
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
      expect(open.some((t) => t.dueDate === tomorrow.toISOString().slice(0, 10))).toBe(true)
      const active = d.phases.filter((p) => p.startDate <= today && p.endDate >= today)
      expect(active).toHaveLength(1)
      expect(d.phases.some((p) => p.endDate < today)).toBe(true)
      expect(d.phases.some((p) => p.startDate > today)).toBe(true)
    }
  })

  it("meetings: one past (minutes, attendance, 2 action items, one a task), one now, one upcoming; pasted links only", () => {
    const d = build()
    const now = new Date("2026-11-22T04:00:00Z")
    const [past, current, upcoming] = d.meetings
    expect(past.endsAt < now && past.minutes).toBeTruthy()
    expect(current.startsAt <= now && current.endsAt > now).toBe(true)
    expect(upcoming.startsAt > now).toBe(true)
    expect(d.meetings.every((m) => !m.googleEventId && !m.googleOwnerId)).toBe(true)
    const items = d.actionItems.filter((i) => i.meetingId === past.id)
    expect(items).toHaveLength(2)
    const converted = items.filter((i) => i.taskId)
    expect(converted).toHaveLength(1)
    expect(d.tasks.some((t) => t.id === converted[0].taskId)).toBe(true)
    expect(d.attendance.filter((a) => a.meetingId === past.id).length).toBeGreaterThan(2)
  })

  it("has the advertised shape", () => {
    const d = build()
    expect(d.project.name).toBe(DEMO_PROJECT_NAME)
    expect(d.project.inviteEnabled).toBe(false)
    expect(d.tasks).toHaveLength(21)
    expect(d.project.nextTaskNumber).toBe(22)
    expect(new Set(d.tasks.map((t) => t.status))).toEqual(
      new Set(["todo", "in_progress", "for_review", "done"]),
    )
    expect(d.tasks.some((t) => !t.assigneeId)).toBe(true)
    expect(d.members.map((m) => m.role).sort()).toEqual([
      "adviser",
      "leader",
      "member",
      "member",
      "member",
    ])
    expect(d.deliverables).toHaveLength(3)
    expect(d.submissions.map((s) => s.status).sort()).toEqual([
      "approved",
      "needs_revision",
      "submitted",
    ])
    expect(d.milestones.length).toBeGreaterThan(0)
    expect(d.rounds).toHaveLength(1)
    expect(d.rounds[0].closedAt).toBeUndefined()
    expect(d.ratings.length).toBeGreaterThan(0)
    expect(d.reports).toHaveLength(1)
    expect(d.reports[0]).toMatchObject({ template: "adviser", createdById: d.members[0].userId })
    expect(d.reports[0].endDate! < d.reports[0].startDate!).toBe(false)
    expect(d.ratings.every((r) => r.raterId !== r.rateeId)).toBe(true)
  })

  it("one deliverable is due in 2 days and one is upcoming", () => {
    const d = build("2026-11-22")
    const days = d.deliverables.map((x) => manilaDay(x.dueAt))
    expect(days).toContain("2026-11-24")
    expect(days.some((x) => x > "2026-11-24")).toBe(true)
  })

  it("submissions are links only (no files)", () => {
    const d = build()
    expect(d.versions.every((v) => v.kind === "link" && v.linkUrl && !v.fileKey)).toBe(true)
  })

  it("Demo Leader has exactly 3 unread notifications", () => {
    const d = build()
    const unread = d.notifications.filter((n) => n.userId === "L" && !n.readAt)
    expect(unread).toHaveLength(3)
    expect(d.notifications.every((n) => n.actorId !== n.userId)).toBe(true)
  })

  it("personas use @demo.invalid emails and one has a long name", () => {
    expect(DEMO_USERS).toHaveLength(5)
    expect(DEMO_USERS.every((u) => u.email.endsWith("@demo.invalid"))).toBe(true)
    expect(DEMO_USERS.some((u) => u.name.length > 40)).toBe(true)
  })

  it("chat: 15 messages among the personas, mentions as tokens, one edited, one removed, 3 unread", () => {
    const d = build()
    expect(d.chat).toHaveLength(15)
    const authors = new Set(d.chat.map((m) => m.authorId))
    expect(authors).toEqual(new Set(Object.values(users)))
    for (const m of d.chat) {
      for (const id of m.mentions ?? []) expect(m.body).toContain(`@{${id}}`)
    }
    expect(d.chat.filter((m) => m.editedAt)).toHaveLength(1)
    expect(d.chat.filter((m) => m.removedAt)).toHaveLength(1)
    const read = d.chatReads[0].lastReadAt as Date
    const unread = d.chat.filter(
      (m) => m.authorId !== "L" && !m.removedAt && (m.createdAt as Date) > read,
    )
    expect(unread).toHaveLength(3)
    const sorted = [...d.chat].sort(
      (a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime(),
    )
    expect(sorted).toEqual(d.chat)
  })

  it("one open proposal with 2 future times and mixed answers; one notice on the upcoming meeting", () => {
    const d = build()
    const NOW = new Date("2026-11-22T04:00:00Z")
    expect(d.proposals).toHaveLength(1)
    expect(d.proposalOptions).toHaveLength(2)
    expect(d.proposalOptions.every((o) => (o.startsAt as Date) > NOW)).toBe(true)
    const answers = new Set(d.proposalAnswers.map((a) => a.answer))
    expect(answers).toEqual(new Set(["free", "busy"]))
    const upcoming = d.meetings[2]
    expect(d.absenceNotices).toEqual([
      expect.objectContaining({ meetingId: upcoming.id, reason: "Family emergency" }),
    ])
    expect((upcoming.startsAt as Date) > NOW).toBe(true)
  })

  it("AI-visible: decisions on two meetings, a past meeting with rough notes, a High and a Medium risk", () => {
    const d = build()
    const byMeeting = new Set(d.decisions.map((x) => x.meetingId))
    expect(byMeeting.size).toBe(2)
    expect(d.decisions.every((x) => x.text.length >= 1 && x.text.length <= 300)).toBe(true)
    const past = d.meetings[0]
    expect(byMeeting.has(past.id!)).toBe(false)
    expect(past.minutes).toMatch(/\n/)
    const today = "2026-11-22"
    const risks = computeRisks({
      tasks: d.tasks.map((t) => ({
        id: t.id!,
        number: t.number!,
        title: t.title,
        status: t.status ?? "todo",
        dueDate: t.dueDate ?? null,
        assigneeId: t.assigneeId ?? null,
      })),
      deliverables: [],
      people: d.members
        .filter((m) => m.role !== "adviser")
        .map((m) => ({
          userId: m.userId,
          name: m.userId,
          role: m.role!,
          active: true,
          onTimeMonth: 0,
        })),
      phases: d.phases.map((p) => ({ name: p.name, startDate: p.startDate, endDate: p.endDate })),
      today,
    })
    expect(risks.some((r) => r.level === "high")).toBe(true)
    expect(risks.some((r) => r.level === "medium")).toBe(true)
  })
})

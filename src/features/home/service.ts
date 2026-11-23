// Pure rules for the Home dashboard.
import { addDays, formatShortDate, manilaDay } from "@/lib/format"
import type { ActivityType, MemberRole, TaskStatus } from "@/server/db/schema"
import { isOverdue } from "@/features/tasks/service"
import { decodeForEdit, removedLabel } from "@/features/chat/service"
import { meetingShortWhen } from "@/features/meetings/service"
import type { PersonStatus } from "@/features/submissions/service"

export type HomeTask = {
  id: string
  number: number
  title: string
  status: TaskStatus
  dueDate: string | null
  assigneeId: string | null
}

export type ReviewItem = {
  submissionId: string
  deliverableId: string
  deliverableTitle: string
  submitterName: string
  submittedAt: Date
}

export type MyDeliverable = {
  id: string
  title: string
  dueAt: Date
  status: PersonStatus
}

export type AttentionItem = {
  key: string
  kind: "task" | "review_task" | "review_submission" | "submit" | "revise" | "rate"
  title: string
  context: string
  action: "Open" | "Review" | "Submit" | "Revise" | "Rate"
  href: string
  overdue: boolean
  /** Sort time (ms): due date / deadline / submitted time. */
  when: number
}

const MAX_ATTENTION = 10
const DAY_MS = 86_400_000

function taskWhen(t: HomeTask) {
  return t.dueDate ? Date.parse(`${t.dueDate}T00:00:00+08:00`) : Number.MAX_SAFE_INTEGER
}

/** "Needs your attention": per role, overdue first, then soonest; max 10. */
export function attentionItems(input: {
  role: MemberRole
  viewerId: string
  projectId: string
  tasks: HomeTask[]
  reviews: ReviewItem[]
  mine: MyDeliverable[]
  today: string
  now: Date
  /** Open peer-evaluation round the viewer hasn't finished rating (from peer-review rateAttention). */
  rate?: { title: string; context: string; when: number } | null
}): AttentionItem[] {
  const { role, viewerId, projectId, tasks, reviews, mine, today, now } = input
  const base = `/p/${projectId}`
  const items: AttentionItem[] = []
  const taskItem = (
    t: HomeTask,
    kind: AttentionItem["kind"],
    action: AttentionItem["action"],
  ): AttentionItem => {
    const overdue = isOverdue(t.dueDate, t.status, today)
    return {
      key: `${kind}-${t.id}`,
      kind,
      title: `#${t.number} ${t.title}`,
      context: overdue
        ? `Overdue · ${formatShortDate(t.dueDate!, now)}`
        : t.dueDate === today
          ? "Due today"
          : t.dueDate
            ? `Due ${formatShortDate(t.dueDate, now)}`
            : "For review",
      action,
      href: `${base}/tasks?task=${t.number}`,
      overdue,
      when: taskWhen(t),
    }
  }
  const reviewItem = (r: ReviewItem): AttentionItem => ({
    key: `sub-${r.submissionId}`,
    kind: "review_submission",
    title: r.deliverableTitle,
    context: `${r.submitterName} · ${r.deliverableTitle}`,
    action: "Review",
    href: `${base}/submissions/${r.deliverableId}`,
    overdue: false,
    when: r.submittedAt.getTime(),
  })
  const open = tasks.filter((t) => t.status !== "done")
  const overdueTasks = open.filter((t) => isOverdue(t.dueDate, t.status, today))

  if (role === "leader") {
    for (const t of overdueTasks) items.push(taskItem(t, "task", "Open"))
    for (const t of open.filter(
      (t) => t.status === "for_review" && !isOverdue(t.dueDate, t.status, today),
    )) {
      items.push(taskItem(t, "review_task", "Review"))
    }
    for (const r of reviews) items.push(reviewItem(r))
  } else if (role === "adviser") {
    for (const r of reviews) items.push(reviewItem(r))
    for (const t of overdueTasks) items.push(taskItem(t, "task", "Open"))
  } else {
    const mineTasks = open.filter((t) => t.assigneeId === viewerId)
    for (const t of mineTasks) {
      if (isOverdue(t.dueDate, t.status, today)) items.push(taskItem(t, "task", "Open"))
      else if (t.dueDate && t.dueDate <= addDays(today, 3)) items.push(taskItem(t, "task", "Open"))
    }
    for (const d of mine) {
      const overdue = d.status === "overdue"
      const soon = d.dueAt.getTime() - now.getTime() <= 7 * DAY_MS
      if ((d.status === "not_submitted" && soon) || overdue) {
        items.push({
          key: `submit-${d.id}`,
          kind: "submit",
          title: d.title,
          context: overdue
            ? `Overdue · ${formatShortDate(d.dueAt, now)}`
            : `Due ${formatShortDate(d.dueAt, now)}`,
          action: "Submit",
          href: `${base}/submissions/${d.id}`,
          overdue,
          when: d.dueAt.getTime(),
        })
      }
      if (d.status === "needs_revision") {
        items.push({
          key: `revise-${d.id}`,
          kind: "revise",
          title: d.title,
          context: "Needs revision",
          action: "Revise",
          href: `${base}/submissions/${d.id}`,
          overdue: false,
          when: d.dueAt.getTime(),
        })
      }
    }
  }
  if (input.rate) {
    items.push({
      key: "rate",
      kind: "rate",
      title: input.rate.title,
      context: input.rate.context,
      action: "Rate",
      href: `${base}/insights/rate`,
      overdue: false,
      when: input.rate.when,
    })
  }
  return items
    .sort((a, b) => (a.overdue === b.overdue ? a.when - b.when : a.overdue ? -1 : 1))
    .slice(0, MAX_ATTENTION)
}

/** "Due this week" (Manila Mon–Sun): Members count their own tasks, others all; open tasks only. */
export function dueThisWeek(
  tasks: HomeTask[],
  week: { startDay: string; endDay: string },
  role: MemberRole,
  viewerId: string,
) {
  return tasks.filter(
    (t) =>
      t.status !== "done" &&
      t.dueDate !== null &&
      t.dueDate >= week.startDay &&
      t.dueDate <= week.endDay &&
      (role !== "member" || t.assigneeId === viewerId),
  ).length
}

export type UpcomingEntry =
  | { kind: "task"; id: string; number: number; title: string; day: string }
  | { kind: "deliverable"; id: string; title: string; day: string; dueAt: Date }

export type UpcomingGroup = { day: string; label: string; entries: UpcomingEntry[] }

/** Next 14 days of task due dates and deliverable deadlines, grouped by Manila day. */
export function upcoming(
  tasks: HomeTask[],
  deliverables: { id: string; title: string; dueAt: Date }[],
  today: string,
  now: Date,
  role: MemberRole,
  viewerId: string,
): UpcomingGroup[] {
  const last = addDays(today, 13)
  const entries: UpcomingEntry[] = []
  for (const t of tasks) {
    if (t.status === "done" || !t.dueDate || t.dueDate < today || t.dueDate > last) continue
    if (role === "member" && t.assigneeId !== viewerId) continue
    entries.push({ kind: "task", id: t.id, number: t.number, title: t.title, day: t.dueDate })
  }
  for (const d of deliverables) {
    const day = manilaDay(d.dueAt)
    if (d.dueAt < now || day > last) continue
    entries.push({ kind: "deliverable", id: d.id, title: d.title, day, dueAt: d.dueAt })
  }
  const days = [...new Set(entries.map((e) => e.day))].sort()
  return days.map((day) => ({
    day,
    label:
      day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : formatShortDate(day, now),
    entries: entries
      .filter((e) => e.day === day)
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "deliverable" ? -1 : 1)),
  }))
}

// --- Activity ---------------------------------------------------------------------------

export type ActivityEntry = {
  id: string
  type: ActivityType
  actorName: string
  subjectName: string | null
  subjectUserId: string | null
  payload: Record<string, string | number | null>
  createdAt: Date
}

/** Review entries only for the submitter, Leaders and Advisers. */
export function canSeeActivity(
  e: { type: ActivityType; subjectUserId: string | null },
  viewer: { id: string; role: MemberRole },
) {
  if (e.type !== "submission_reviewed") return true
  return viewer.role !== "member" || e.subjectUserId === viewer.id
}

const STATUS_WORD: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  for_review: "For review",
  done: "Done",
}
const ROLE_WORD: Record<string, string> = { leader: "Leader", member: "Member", adviser: "Adviser" }

export function activityText(e: ActivityEntry): string {
  const p = e.payload
  const task = p.number ? `#${p.number} ${p.title ?? ""}`.trim() : String(p.title ?? "a task")
  switch (e.type) {
    case "member_joined":
      return `${e.actorName} joined the project`
    case "member_left":
      return `${e.actorName} left the project`
    case "member_removed":
      return `${e.actorName} removed ${e.subjectName ?? "a member"}`
    case "role_changed":
      return `${e.actorName} made ${e.subjectName ?? "someone"} ${ROLE_WORD[String(p.role)] ?? "a member"}`
    case "task_created":
      return `${e.actorName} created ${task}`
    case "task_moved":
      return `${e.actorName} moved ${task} to ${STATUS_WORD[String(p.status)] ?? "a new status"}`
    case "task_done":
      return `${e.actorName} marked ${task} done`
    case "task_assigned":
      return `${e.actorName} assigned ${task} to ${e.subjectName ?? "someone"}`
    case "comment_added":
      return `${e.actorName} commented on ${task}`
    case "deliverable_created":
      return `${e.actorName} asked for ${p.title}`
    case "submission_submitted":
      return Number(p.version) > 1
        ? `${e.actorName} submitted v${p.version} of ${p.title}`
        : `${e.actorName} submitted ${p.title}`
    case "submission_reviewed":
      return p.decision === "approved"
        ? `${e.actorName} approved ${e.subjectName ?? "a"}'s ${p.title}`.replace(" a's", " a")
        : `${e.actorName} asked ${e.subjectName ?? "someone"} to revise ${p.title}`
    case "deadline_moved":
      return typeof p.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.to)
        ? `${e.actorName} moved ${p.title} to ${formatShortDate(p.to, e.createdAt)}`
        : `${e.actorName} moved ${p.title}`
    default:
      return `${e.actorName} made a change`
  }
}

// --- Home summary cards ----------------------------------------------------------------------
// One card per area. Lines with nothing to say are left out ("0 overdue" never shows). Members get
// only their own numbers, exactly like the screens behind each card.

export type HomeCard = {
  lines: string[]
  /** Shown instead of lines when there is nothing to say. */
  empty: string | null
  /** First-step button (never on archived projects). */
  action: { label: string; href: string } | null
}

export const NOTHING_YET = "Nothing here yet."
export const ALL_CAUGHT_UP = "You're all caught up."
export const FIRST_TASK = "Add your first task."
export const INVITE_GROUP = "Invite your group."
export const NOTHING_THIS_WEEK = "Nothing scheduled this week."
export const NO_MESSAGES = "No messages yet."

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function dayWord(day: string, today: string, now: Date) {
  if (day === today) return "today"
  if (day === addDays(today, 1)) return "tomorrow"
  return formatShortDate(day, now)
}

const card = (lines: string[], empty: string | null = null, action: HomeCard["action"] = null) => ({
  lines: lines.filter(Boolean),
  empty: lines.filter(Boolean).length ? null : empty,
  action,
})

/** Work: tasks and deliverables. Leaders/Advisers see the project; Members see their own work. */
export function workCard(input: {
  role: MemberRole
  viewerId: string
  projectId: string
  tasks: HomeTask[]
  reviews: ReviewItem[]
  /** Deliverables the viewer may see (Members: only theirs, with their status). */
  deliverables: {
    id: string
    title: string
    dueAt: Date
    myStatus: PersonStatus | null
    assignedToMe: boolean
  }[]
  today: string
  now: Date
  canCreateTask: boolean
}): HomeCard {
  const { role, viewerId, tasks, today, now } = input
  const base = `/p/${input.projectId}`
  const member = role === "member"
  const scope = member ? tasks.filter((t) => t.assigneeId === viewerId) : tasks
  const open = scope.filter((t) => t.status !== "done")
  const overdue = open.filter((t) => isOverdue(t.dueDate, t.status, today)).length
  const toSubmit = input.deliverables.filter(
    (d) =>
      d.assignedToMe &&
      (d.myStatus === null ||
        d.myStatus === "not_submitted" ||
        d.myStatus === "overdue" ||
        d.myStatus === "needs_revision"),
  )
  const nothingAtAll = tasks.length === 0 && input.deliverables.length === 0

  type Next = { when: number; text: string }
  const nexts: Next[] = []
  for (const t of open) {
    if (!t.dueDate || t.dueDate < today) continue
    nexts.push({
      when: Date.parse(`${t.dueDate}T00:00:00+08:00`),
      text: `#${t.number} ${t.title} · ${dayWord(t.dueDate, today, now)}`,
    })
  }
  const nextDeliverables = member ? toSubmit : input.deliverables
  for (const d of nextDeliverables) {
    if (d.dueAt < now) continue
    nexts.push({
      when: d.dueAt.getTime(),
      text: `${d.title} · ${dayWord(manilaDay(d.dueAt), today, now)}`,
    })
  }
  const next = nexts.sort((a, b) => a.when - b.when)[0]

  if (member) {
    if (open.length === 0 && toSubmit.length === 0) {
      return card([], nothingAtAll ? NOTHING_YET : ALL_CAUGHT_UP)
    }
    return card([
      open.length
        ? `${plural(open.length, "open task")}${overdue ? ` · ${overdue} overdue` : ""}`
        : "",
      toSubmit.length ? `${plural(toSubmit.length, "deliverable")} to submit` : "",
      next ? `Next: ${next.text}` : "",
    ])
  }
  if (nothingAtAll) {
    return role === "leader" && input.canCreateTask
      ? card([], FIRST_TASK, { label: "New task", href: `${base}/tasks?new=1` })
      : card([], NOTHING_YET)
  }
  const forReview = open.filter((t) => t.status === "for_review").length
  return card(
    [
      open.length
        ? `${plural(open.length, "open task")}${overdue ? ` · ${overdue} overdue` : ""}`
        : "No open tasks",
      forReview ? `${forReview} for review` : "",
      input.reviews.length ? `${plural(input.reviews.length, "submission")} to review` : "",
      next ? `Next: ${next.text}` : "",
    ],
    NOTHING_YET,
  )
}

/** Calendar: today and tomorrow (max 3 rows), next meeting within 7 days, current phase. */
export function calendarCard(input: {
  groups: UpcomingGroup[]
  meeting: { title: string; startsAt: Date; endsAt?: Date } | null
  phase: { name: string; endDate: string } | null
  today: string
  now: Date
}): HomeCard {
  const { today, now } = input
  const soon = input.groups.filter((g) => g.day === today || g.day === addDays(today, 1))
  const rows: string[] = []
  for (const g of soon) {
    for (const e of g.entries) {
      rows.push(`${g.label}: ${e.kind === "task" ? `#${e.number} ${e.title}` : e.title}`)
    }
  }
  const shown = rows.slice(0, 3)
  if (rows.length > 3) shown.push(`+${rows.length - 3} more`)
  const m = input.meeting
  const inWeek = m && m.startsAt.getTime() - now.getTime() <= 7 * DAY_MS
  const meetingLine =
    m && inWeek
      ? m.startsAt <= now
        ? `Happening now: ${m.title}`
        : `Next meeting: ${meetingShortWhen(m.startsAt, now)} · ${m.title}`
      : ""
  const phaseLine = input.phase
    ? `Phase: ${input.phase.name} · until ${formatShortDate(input.phase.endDate, now)}`
    : ""
  return card([...shown, meetingLine, phaseLine], NOTHING_THIS_WEEK)
}

/** Chat: unread count and the last message as one plain line. */
export function chatCard(input: {
  unread: number
  last: {
    authorId: string
    authorName: string
    body: string
    removedAt: Date | null
    removedById: string | null
  } | null
  names: Record<string, string>
}): HomeCard {
  const { last } = input
  if (!last) return card([], NO_MESSAGES)
  const text = last.removedAt
    ? removedLabel(last)
    : decodeForEdit(last.body, input.names).text.replace(/\s+/g, " ").trim()
  return card([
    input.unread > 0 ? `${input.unread} unread` : "All caught up",
    `${last.authorName}: ${text}`,
  ])
}

/** Insights: Leaders/Advisers see the project; Members only their own row and rating progress. */
export function insightsCard(input: {
  role: MemberRole
  empty: boolean
  /** Contribution rows the viewer may see (Members: their own only), last 30 days. */
  rows: { c: { done: number; withDue: number; onTime: number; overdue: number } }[]
  percentDone: number | null
  peerOpen: { done: number; total: number } | null
}): HomeCard {
  if (input.empty) return card([], EMPTY_INSIGHTS)
  if (input.role === "member") {
    const me = input.rows[0]?.c
    return card(
      [
        me
          ? `${me.done} done${me.withDue ? ` · ${me.onTime}/${me.withDue} on time (30 days)` : ""}`
          : "",
        input.peerOpen
          ? `Peer evaluation open · you rated ${input.peerOpen.done} of ${input.peerOpen.total}`
          : "",
      ],
      NOTHING_YET,
    )
  }
  const withDue = input.rows.reduce((n, r) => n + r.c.withDue, 0)
  const onTime = input.rows.reduce((n, r) => n + r.c.onTime, 0)
  const late = input.rows.filter((r) => r.c.overdue > 0).length
  return card(
    [
      input.percentDone !== null ? `${input.percentDone}% of tasks done` : "",
      withDue ? `${onTime}/${withDue} on time (30 days)` : "",
      late ? `${plural(late, "person", "people")} with overdue work` : "",
      input.peerOpen
        ? `Peer evaluation open · ${input.peerOpen.done} of ${input.peerOpen.total} done`
        : "",
    ],
    NOTHING_YET,
  )
}

const EMPTY_INSIGHTS = "Insights appear once tasks and deliverables are assigned."

const ROLE_PLURAL: Record<MemberRole, [string, string]> = {
  leader: ["Leader", "Leaders"],
  member: ["Member", "Members"],
  adviser: ["Adviser", "Advisers"],
}

/** Team: Leaders see the role mix and the invite switch; others see the count and the Leaders. */
export function teamCard(input: {
  role: MemberRole
  members: { name: string; role: MemberRole }[]
  inviteEnabled: boolean
  demo: boolean
  writable: boolean
  inviteUrl: string
}): HomeCard {
  const n = input.members.length
  const count = plural(n, "member")
  if (input.role === "leader") {
    if (n <= 1 && input.writable && !input.demo && input.inviteEnabled) {
      return card([], INVITE_GROUP, { label: "Copy invite link", href: input.inviteUrl })
    }
    const mix = (["leader", "member", "adviser"] as const)
      .map((r) => {
        const k = input.members.filter((m) => m.role === r).length
        return k ? `${k} ${ROLE_PLURAL[r][k === 1 ? 0 : 1]}` : ""
      })
      .filter(Boolean)
      .join(", ")
    return card([
      `${count} · ${mix}`,
      input.demo
        ? "Invites are off in the demo."
        : `Invite link ${input.inviteEnabled ? "on" : "off"}`,
    ])
  }
  const leaders = input.members.filter((m) => m.role === "leader").map((m) => m.name)
  const shown = leaders.slice(0, 2).join(", ")
  const more = leaders.length > 2 ? ` +${leaders.length - 2}` : ""
  return card([
    count,
    leaders.length ? `${leaders.length === 1 ? "Leader" : "Leaders"}: ${shown}${more}` : "",
  ])
}

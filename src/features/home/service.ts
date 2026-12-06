// Pure rules for the Home dashboard.
import { LOG_ONLY_TYPES } from "@/features/activity/service"
import { addDays, formatShortDate, manilaDay } from "@/lib/format"
import type { ActivityType, MemberRole, TaskStatus } from "@/server/db/schema"
import { attentionTitle, optionsRangeText } from "@/features/meetings/proposals"
import { isOverdue } from "@/features/tasks/service"
import type { PersonStatus } from "@/features/submissions/service"

export type HomeTask = {
  id: string
  number: number
  title: string
  status: TaskStatus
  dueDate: string | null
  assigneeId: string | null
  /** Dashboard only (optional so callers that build tasks by hand need not set them). */
  completedAt?: Date | null
  createdAt?: Date
}

export type ReviewItem = {
  submissionId: string
  deliverableId: string
  deliverableTitle: string
  submitterName: string
  /** Used only by the Ask Dueable opt-out filter. */
  submitterId?: string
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
  kind: "task" | "review_task" | "review_submission" | "submit" | "revise" | "rate" | "answer"
  title: string
  context: string
  action: "Open" | "Review" | "Submit" | "Revise" | "Rate" | "Answer"
  href: string
  overdue: boolean
  /** Sort time (ms): due date / deadline / submitted time. */
  when: number
}

const DAY_MS = 86_400_000

function taskWhen(t: HomeTask) {
  return t.dueDate ? Date.parse(`${t.dueDate}T00:00:00+08:00`) : Number.MAX_SAFE_INTEGER
}

/** "Needs your attention": per role, overdue first, then soonest (Home shows 5, then "See all"). */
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
  /** Open meeting proposals the viewer still has to answer (future options only). */
  proposals?: { id: string; title: string; options: { startsAt: Date }[] }[]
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
  for (const p of input.proposals ?? []) {
    items.push({
      key: `answer-${p.id}`,
      kind: "answer",
      title: attentionTitle(p.title),
      context: optionsRangeText(p.options, now),
      action: "Answer",
      href: `${base}/meetings/proposals/${p.id}`,
      overdue: false,
      when: Math.min(...p.options.map((o) => o.startsAt.getTime())),
    })
  }
  return items.sort((a, b) => (a.overdue === b.overdue ? a.when - b.when : a.overdue ? -1 : 1))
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
  // Archive/restore and invite-link changes live only in Team › Activity log.
  if (LOG_ONLY_TYPES.has(e.type)) return false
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

// --- Shared text ------------------------------------------------------------------------------

export const ALL_CAUGHT_UP = "You're all caught up."
export const NOTHING_THIS_WEEK = "Nothing scheduled this week."

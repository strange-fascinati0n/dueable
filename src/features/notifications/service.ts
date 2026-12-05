// Pure notification rules: lazy due reminders, recipients, text, links, grouping.
import { meetingStartText } from "@/features/meetings/service"
import {
  addDays,
  formatDateTime,
  formatShortDate,
  formatShortDateTime,
  formatTime,
  manilaDay,
  manilaParts,
  manilaToday,
} from "@/lib/format"
import type {
  MemberRole,
  NotificationKind,
  NotificationPayload,
  TaskStatus,
} from "@/server/db/schema"

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** Deliverables count as "due soon" within this window before the deadline. */
export const DELIVERABLE_SOON_MS = 48 * HOUR_MS
/** Older overdue work gets no reminder (avoids a flood when the feature first runs). */
export const OVERDUE_BACKLOG_DAYS = 14
/** The bell shows the last 30 days, at most 50 rows. */
export const PANEL_DAYS = 30
export const PANEL_LIMIT = 50

export type NewNotification = {
  userId: string
  /** null = account-level (new_sign_in). */
  projectId: string | null
  kind: NotificationKind
  actorId?: string | null
  taskId?: string | null
  deliverableId?: string | null
  submissionId?: string | null
  meetingId?: string | null
  payload: NotificationPayload
  dedupeKey?: string | null
}

// --- Lazy due reminders ---------------------------------------------------------------------

/** Run the due check only once per Manila day per user. */
export function shouldRunDueCheck(lastDay: string | null, today: string) {
  return lastDay === null || lastDay < today
}

/** Tasks assigned to the user in active, unarchived projects (caller filters those). */
export type DueTask = {
  id: string
  projectId: string
  number: number
  title: string
  status: TaskStatus
  dueDate: string | null
}

/** Deliverables assigned to the user in active, unarchived projects (caller filters those). */
export type DueDeliverable = {
  id: string
  projectId: string
  title: string
  dueAt: Date
  /** Any submission (incl. "needs revision") counts as submitted. */
  submitted: boolean
}

/** Meetings in the user's active, unarchived projects (caller filters those). */
export type DueMeeting = {
  id: string
  projectId: string
  title: string
  startsAt: Date
  endsAt: Date
}

/**
 * Reminders to create now. Keys include the deadline, so each fires once per deadline value and a
 * moved deadline yields a new one.
 */
export function dueReminders(input: {
  userId: string
  tasks: DueTask[]
  deliverables: DueDeliverable[]
  meetings?: DueMeeting[]
  now: Date
}): NewNotification[] {
  const { userId, now } = input
  const today = manilaToday(now)
  const tomorrow = addDays(today, 1)
  const oldest = addDays(today, -OVERDUE_BACKLOG_DAYS)
  const out: NewNotification[] = []
  for (const t of input.tasks) {
    if (t.status === "done" || !t.dueDate) continue
    let kind: NotificationKind | null = null
    if (t.dueDate === tomorrow) kind = "task_due_soon"
    else if (t.dueDate < today && t.dueDate >= oldest) kind = "task_overdue"
    if (!kind) continue
    out.push({
      userId,
      projectId: t.projectId,
      kind,
      taskId: t.id,
      payload: { number: t.number, title: t.title, dueDate: t.dueDate },
      dedupeKey: `${kind}:${t.id}:${t.dueDate}`,
    })
  }
  for (const d of input.deliverables) {
    if (d.submitted) continue
    const ms = d.dueAt.getTime() - now.getTime()
    let kind: NotificationKind | null = null
    if (ms >= 0 && ms <= DELIVERABLE_SOON_MS) kind = "deliverable_due_soon"
    else if (ms < 0 && -ms <= OVERDUE_BACKLOG_DAYS * DAY_MS) kind = "deliverable_overdue"
    if (!kind) continue
    out.push({
      userId,
      projectId: d.projectId,
      kind,
      deliverableId: d.id,
      payload: { title: d.title, dueAt: d.dueAt.getTime() },
      dedupeKey: `${kind}:${d.id}:${d.dueAt.getTime()}`,
    })
  }
  // "Chapter 3 planning is today at 4:00 PM": once per meeting per Manila day, until it ends.
  for (const m of input.meetings ?? []) {
    if (manilaDay(m.startsAt) !== today || m.endsAt <= now) continue
    out.push({
      userId,
      projectId: m.projectId,
      kind: "meeting_today",
      meetingId: m.id,
      payload: { title: m.title, startsAt: m.startsAt.getTime() },
      dedupeKey: `meeting_today:${m.id}:${today}`,
    })
  }
  return out
}

// --- Recipients -----------------------------------------------------------------------------

/** New task assignee, unless unchanged, cleared or the actor themself. */
export function taskAssignRecipient(
  actorId: string,
  before: string | null,
  after: string | null,
): string | null {
  if (!after || after === before || after === actorId) return null
  return after
}

/** People newly required to submit (not on later edits that add no one), minus the actor. */
export function deliverableAssignRecipients(before: string[], after: string[], actorId: string) {
  const had = new Set(before)
  return [...new Set(after)].filter((id) => !had.has(id) && id !== actorId)
}

/** Every active Leader and Adviser except the submitter. */
export function submissionReceivedRecipients(
  members: { userId: string; role: MemberRole }[],
  submitterId: string,
) {
  return [
    ...new Set(
      members
        .filter((m) => (m.role === "leader" || m.role === "adviser") && m.userId !== submitterId)
        .map((m) => m.userId),
    ),
  ]
}

/** Meeting scheduled/changed/cancelled: every active member (Advisers too) except the actor. */
export function meetingRecipients(members: { userId: string }[], actorId: string): string[] {
  return [...new Set(members.map((m) => m.userId))].filter((id) => id !== actorId)
}

/** "I can't attend": active Leaders except the sender (the reason never goes in a notification). */
export function leaderRecipients(
  members: { userId: string; role: MemberRole }[],
  actorId: string,
): string[] {
  return [
    ...new Set(
      members.filter((m) => m.role === "leader" && m.userId !== actorId).map((m) => m.userId),
    ),
  ]
}

/** What a meeting edit changed for notification purposes, or null (title/agenda only = silent). */
export function meetingChange(
  before: { startsAt: Date; endsAt: Date; location: string | null; meetingUrl: string | null },
  after: { startsAt: Date; endsAt: Date; location: string | null; meetingUrl: string | null },
): "time" | "place" | null {
  if (
    before.startsAt.getTime() !== after.startsAt.getTime() ||
    before.endsAt.getTime() !== after.endsAt.getTime()
  )
    return "time"
  if ((before.location ?? null) !== (after.location ?? null)) return "place"
  if ((before.meetingUrl ?? null) !== (after.meetingUrl ?? null)) return "place"
  return null
}

/** Review results go only to the submitter (never to a reviewer reviewing themself). */
export function reviewRecipient(submitterId: string, reviewerId: string): string | null {
  return submitterId === reviewerId ? null : submitterId
}

// --- Text and links -------------------------------------------------------------------------

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export type NotificationView = {
  kind: NotificationKind
  /** null = account-level (new_sign_in). */
  projectId: string | null
  /** When it was created (new_sign_in shows it in its text). */
  createdAt?: Date
  taskId: string | null
  deliverableId: string | null
  meetingId?: string | null
  actorId: string | null
  actorName: string | null
  payload: NotificationPayload
}

function taskLabel(p: NotificationPayload) {
  return p.number ? `#${p.number} ${p.title ?? ""}`.trim() : (p.title ?? "A task")
}

/**
 * "#12 Write Chapter 2 is at high risk: due in 2 days, still To do." (assignee) or
 * "#12 Write Chapter 2 (Ana) is at high risk: …" (Leaders).
 */
export function riskHighText(p: NotificationPayload): string {
  const label = p.number ? taskLabel(p) : (p.title ?? "A deliverable")
  const who = p.assignee ? ` (${p.assignee})` : ""
  const why = p.reason ? `: ${p.reason.charAt(0).toLowerCase()}${p.reason.slice(1)}` : ""
  return `${label}${who} is at high risk${why}.`
}

/** The Account card listing where you're signed in. */
export const SIGNED_IN_HREF = "/account#signed-in"
/** Shown where the project name goes for account-level items. */
export const ACCOUNT_LABEL = "Account"

/** "New sign-in: Safari on iPhone · Dec 5, 2026, 3:42 PM. Not you? Review where you're signed in." */
export function newSignInText(device: string, at?: Date): string {
  const when = at ? ` · ${formatDateTime(at)}` : ""
  return `New sign-in: ${device}${when}. Not you? Review where you're signed in.`
}

/** One line per kind (the bell's row text). */
export function notificationText(n: NotificationView, now: Date = new Date()): string {
  const p = n.payload
  const actor = n.actorName ?? "Someone"
  const title = p.title ?? "a deliverable"
  const due = typeof p.dueAt === "number" ? new Date(p.dueAt) : null
  const starts = typeof p.startsAt === "number" ? new Date(p.startsAt) : null
  const meetingTitle = p.title ?? "A meeting"
  switch (n.kind) {
    case "task_due_soon":
      return `${taskLabel(p)} is due tomorrow`
    case "task_overdue":
      return p.dueDate
        ? `${taskLabel(p)} is overdue (due ${formatShortDate(p.dueDate, now)})`
        : `${taskLabel(p)} is overdue`
    case "deliverable_due_soon":
      return due
        ? `${title} is due ${WEEKDAYS[manilaParts(due).weekday]}, ${formatShortDateTime(due, now)}`
        : `${title} is due soon`
    case "deliverable_overdue":
      return `${title} is past its deadline`
    case "task_assigned":
      return `${actor} assigned you ${taskLabel(p)}`
    case "deliverable_assigned":
      return due
        ? `${actor} added a deliverable for you: ${title}, due ${formatShortDate(due, now)}`
        : `${actor} added a deliverable for you: ${title}`
    case "submission_received":
      return (p.version ?? 1) > 1
        ? `${actor} submitted ${title} (version ${p.version})`
        : `${actor} submitted ${title}`
    case "submission_approved":
      return `${actor} approved ${title}`
    case "submission_needs_revision":
      return `${actor} asked for revisions on ${title}`
    case "meeting_scheduled":
      return starts
        ? `${actor} scheduled ${meetingTitle} for ${meetingStartText(starts, now)}`
        : `${actor} scheduled ${meetingTitle}`
    case "meeting_changed":
      return p.change === "time" && starts
        ? `${meetingTitle} moved to ${meetingStartText(starts, now)}`
        : `${meetingTitle} has a new place or link`
    case "meeting_cancelled":
      return `${meetingTitle} was cancelled`
    case "meeting_today":
      return starts
        ? `${meetingTitle} is today at ${formatTime(starts)}`
        : `${meetingTitle} is today`
    case "meeting_proposed":
      return `${actor} proposed times for ${meetingTitle}. Mark when you're busy`
    case "meeting_proposal_changed":
      return `New times for ${meetingTitle}`
    case "meeting_cant_attend":
      return `${actor} can't attend ${meetingTitle}`
    case "chat_mention":
      return `${actor} mentioned you in ${p.title ?? "the project"} chat`
    case "new_sign_in":
      return newSignInText(p.device ?? "Unknown device", n.createdAt)
    case "risk_high":
      return riskHighText(p)
    default:
      return "Something changed"
  }
}

export type KindTone =
  | "soon"
  | "overdue"
  | "assigned"
  | "received"
  | "approved"
  | "revise"
  | "meeting"
  | "mention"
  | "signIn"
  | "risk"

export function kindTone(kind: NotificationKind): KindTone {
  switch (kind) {
    case "task_due_soon":
    case "deliverable_due_soon":
      return "soon"
    case "task_overdue":
    case "deliverable_overdue":
      return "overdue"
    case "task_assigned":
    case "deliverable_assigned":
      return "assigned"
    case "submission_received":
      return "received"
    case "submission_approved":
      return "approved"
    case "meeting_scheduled":
    case "meeting_changed":
    case "meeting_cancelled":
    case "meeting_today":
    case "meeting_proposed":
    case "meeting_proposal_changed":
    case "meeting_cant_attend":
      return "meeting"
    case "chat_mention":
      return "mention"
    case "new_sign_in":
      return "signIn"
    case "risk_high":
      return "risk"
    default:
      return "revise"
  }
}

/** Where a row opens. Leaders/Advisers land on the submitter's review for "submitted". */
export function notificationHref(n: NotificationView): string {
  if (n.kind === "new_sign_in" || !n.projectId) return SIGNED_IN_HREF
  const base = `/p/${n.projectId}`
  if (n.kind === "chat_mention") {
    return n.payload.messageId ? `${base}/chat?m=${n.payload.messageId}` : `${base}/chat`
  }
  if (n.kind === "meeting_proposed" || n.kind === "meeting_proposal_changed") {
    return n.payload.proposalId
      ? `${base}/meetings/proposals/${n.payload.proposalId}`
      : `${base}/meetings`
  }
  if (n.kind.startsWith("meeting_")) {
    return n.meetingId ? `${base}/meetings/${n.meetingId}` : `${base}/meetings`
  }
  if (n.kind === "risk_high" && !n.taskId) {
    return n.deliverableId ? `${base}/submissions/${n.deliverableId}` : `${base}/insights`
  }
  if (
    n.kind === "task_due_soon" ||
    n.kind === "task_overdue" ||
    n.kind === "task_assigned" ||
    n.kind === "risk_high"
  ) {
    return n.payload.number ? `${base}/tasks?task=${n.payload.number}` : `${base}/tasks`
  }
  if (!n.deliverableId) return `${base}/submissions`
  const page = `${base}/submissions/${n.deliverableId}`
  return n.kind === "submission_received" && n.actorId ? `${page}?person=${n.actorId}` : page
}

// --- Risk bell ------------------------------------------------------------------------------

/** What the bell needs from a computed risk (copilot/risk.ts RiskItem). */
export type BellRisk = {
  kind: "task" | "deliverable"
  id: string
  key: string
  number: number | null
  title: string
  dueDate: string
  level: "high" | "medium"
  assigneeId: string | null
  assigneeName: string | null
  /** Already worded by copilot/warnings.ts reasonLine. */
  reason: string
}

/**
 * risk_high bells for one person in one project: the first time an item is High for this due date
 * (the key carries the due date, so a moved date can ring again). Active Leaders get every High
 * item; Members only their own tasks; Advisers none. Items this person dismissed today are skipped.
 */
export function riskHighRows(input: {
  userId: string
  role: MemberRole
  projectId: string
  risks: BellRisk[]
  dismissed: ReadonlySet<string>
}): NewNotification[] {
  const { userId, role, projectId } = input
  if (role === "adviser") return []
  const out: NewNotification[] = []
  for (const r of input.risks) {
    if (r.level !== "high" || input.dismissed.has(r.key)) continue
    const own = r.kind === "task" && r.assigneeId === userId
    if (role === "member" && !own) continue
    out.push({
      userId,
      projectId,
      kind: "risk_high",
      taskId: r.kind === "task" ? r.id : null,
      deliverableId: r.kind === "deliverable" ? r.id : null,
      payload: {
        title: r.title,
        ...(r.number ? { number: r.number } : {}),
        dueDate: r.dueDate,
        reason: r.reason,
        ...(!own && r.assigneeName ? { assignee: r.assigneeName } : {}),
      },
      dedupeKey: `risk_high:${r.id}:${r.dueDate}`,
    })
  }
  return out
}

// --- Panel ----------------------------------------------------------------------------------

export type DayGroup<T> = { label: "Today" | "Yesterday" | "Earlier"; items: T[] }

/** Group newest-first rows into Today / Yesterday / Earlier (Manila days); empty groups dropped. */
export function groupByDay<T extends { createdAt: Date }>(items: T[], now: Date): DayGroup<T>[] {
  const today = manilaDay(now)
  const yesterday = addDays(today, -1)
  const groups: DayGroup<T>[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Earlier", items: [] },
  ]
  for (const item of items) {
    const day = manilaDay(item.createdAt)
    groups[day >= today ? 0 : day === yesterday ? 1 : 2].items.push(item)
  }
  return groups.filter((g) => g.items.length > 0)
}

/** Unread badge: none at 0, "1"–"9", then "9+". */
export function badgeLabel(unread: number): string | null {
  if (unread <= 0) return null
  return unread > 9 ? "9+" : String(unread)
}

/** "Notifications, 3 unread" / "Notifications". */
export function bellLabel(unread: number) {
  return unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
}

// Pure task rules: ownership, status transitions, due labels, sort order, links.
import { addDays, daysBetween, formatShortDate } from "@/lib/format"
import type { MemberRole, TaskPriority, TaskStatus } from "@/server/db/schema"

export const STATUSES: TaskStatus[] = ["todo", "in_progress", "for_review", "done"]
export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  for_review: "For review",
  done: "Done",
}
export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
}
const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 }

export type TaskOwnership = {
  status: TaskStatus
  assigneeId: string | null
  createdById: string
}

export const MEMBER_DONE_HINT = "A Leader marks tasks Done."
export const DONE_LOCKED_NOTE = "This task is done. Ask a Leader to reopen it."
export const ONLY_LEADER_DONE = "Only a Leader can mark tasks Done."

export function isOwnTask(t: TaskOwnership, userId: string) {
  return t.assigneeId === userId || t.createdById === userId
}

/** Can this viewer edit fields (title, description, assignee, due, priority, subtasks, links)? */
export function canEditTask(role: MemberRole, t: TaskOwnership, userId: string): boolean {
  if (role === "leader") return true
  if (role === "member") return isOwnTask(t, userId) && t.status !== "done"
  return false
}

/** Statuses this viewer may move the task to (excluding its current one is the caller's job). */
export function allowedStatuses(role: MemberRole, t: TaskOwnership, userId: string): TaskStatus[] {
  if (role === "leader") return STATUSES
  if (role === "member" && isOwnTask(t, userId) && t.status !== "done") {
    return ["todo", "in_progress", "for_review"]
  }
  return []
}

export type MoveCheck = { ok: true } | { ok: false; error: string }

export function checkMove(
  role: MemberRole,
  t: TaskOwnership,
  userId: string,
  to: TaskStatus,
): MoveCheck {
  if (t.status === to) return { ok: true }
  if (allowedStatuses(role, t, userId).includes(to)) return { ok: true }
  if (to === "done" && role === "member") return { ok: false, error: ONLY_LEADER_DONE }
  if (t.status === "done" && role === "member") return { ok: false, error: DONE_LOCKED_NOTE }
  return { ok: false, error: "You can't move this task." }
}

/** completedAt follows Done: set when moved to Done, cleared when moved out. */
export function completedAtFor(
  from: TaskStatus,
  to: TaskStatus,
  current: Date | null,
  now: Date,
): Date | null {
  if (to === "done") return from === "done" ? current : now
  return null
}

export function canArchiveTask(role: MemberRole, t: TaskOwnership, userId: string) {
  if (role === "leader") return true
  return role === "member" && t.createdById === userId
}

export function canCreateTask(role: MemberRole) {
  return role === "leader" || role === "member"
}

/** Members may assign only themselves or nobody; Leaders anyone active (Leader/Member). */
export function canAssignTo(role: MemberRole, userId: string, assigneeId: string | null): boolean {
  if (role === "leader") return true
  if (role === "member") return assigneeId === null || assigneeId === userId
  return false
}

/** Note under the title when the viewer can't edit. */
export function readOnlyNote(
  role: MemberRole,
  t: TaskOwnership,
  userId: string,
  ownerName: string | null,
): string | null {
  if (canEditTask(role, t, userId)) return null
  if (role === "member" && isOwnTask(t, userId) && t.status === "done") return DONE_LOCKED_NOTE
  if (role === "member")
    return `Only ${ownerName ?? "the task owner"} or a Leader can edit this task.`
  return null
}

// --- Due dates (Manila calendar days) -----------------------------------------------------

export type DueKind = "none" | "overdue" | "today" | "tomorrow" | "later"
export type DueInfo = {
  kind: DueKind
  label: string | null
  tone: "danger" | "warning" | "neutral"
}

export function isOverdue(dueDate: string | null, status: TaskStatus, today: string): boolean {
  return Boolean(dueDate) && status !== "done" && today > (dueDate as string)
}

export function dueInfo(
  dueDate: string | null,
  status: TaskStatus,
  today: string,
  now = new Date(),
): DueInfo {
  if (!dueDate) return { kind: "none", label: null, tone: "neutral" }
  const short = formatShortDate(dueDate, now)
  if (status === "done") return { kind: "later", label: short, tone: "neutral" }
  if (isOverdue(dueDate, status, today))
    return { kind: "overdue", label: `Overdue · ${short}`, tone: "danger" }
  if (dueDate === today) return { kind: "today", label: "Due today", tone: "warning" }
  if (dueDate === addDays(today, 1))
    return { kind: "tomorrow", label: "Due tomorrow", tone: "warning" }
  return { kind: "later", label: short, tone: "neutral" }
}

export function dueWithinDays(dueDate: string | null, today: string, days: number) {
  if (!dueDate) return false
  const d = daysBetween(today, dueDate)
  return d >= 0 && d <= days
}

// --- Sorting ---------------------------------------------------------------------------

export type SortableTask = {
  number: number
  dueDate: string | null
  priority: TaskPriority
  status: TaskStatus
}

/** Board order: overdue first, then due date ascending (none last), then priority High→Low, then number. */
export function compareTasks(today: string) {
  return (a: SortableTask, b: SortableTask) => {
    const ao = isOverdue(a.dueDate, a.status, today) ? 0 : 1
    const bo = isOverdue(b.dueDate, b.status, today) ? 0 : 1
    if (ao !== bo) return ao - bo
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      return a.dueDate < b.dueDate ? -1 : 1
    }
    const p = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
    if (p !== 0) return p
    return a.number - b.number
  }
}

export function sortTasks<T extends SortableTask>(
  tasks: T[],
  today: string,
  by: "board" | "due" | "priority" = "board",
): T[] {
  const base = compareTasks(today)
  const cmp =
    by === "priority"
      ? (a: T, b: T) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || base(a, b)
      : by === "due"
        ? (a: T, b: T) => {
            if (a.dueDate === b.dueDate) return base(a, b)
            if (!a.dueDate) return 1
            if (!b.dueDate) return -1
            return a.dueDate < b.dueDate ? -1 : 1
          }
        : base
  return [...tasks].sort(cmp)
}

// --- Links ----------------------------------------------------------------------------

export const HTTPS_ONLY = "Use a link that starts with https://"

export function defaultLinkLabel(url: URL): string {
  const host = url.hostname.toLowerCase()
  if (host === "docs.google.com") {
    if (url.pathname.startsWith("/document")) return "Google Doc"
    if (url.pathname.startsWith("/spreadsheets")) return "Google Sheet"
    if (url.pathname.startsWith("/presentation")) return "Google Slides"
    return "Google Drive file"
  }
  if (host === "drive.google.com") return "Google Drive file"
  return host.replace(/^www\./, "")
}

export type LinkCheck = { ok: true; url: string; label: string } | { ok: false; error: string }

export function validateLink(raw: string, label?: string | null): LinkCheck {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 2000) return { ok: false, error: HTTPS_ONLY }
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, error: HTTPS_ONLY }
  }
  if (url.protocol !== "https:" || !url.hostname.includes("."))
    return { ok: false, error: HTTPS_ONLY }
  const l = (label ?? "").trim().slice(0, 80)
  return { ok: true, url: url.toString(), label: l || defaultLinkLabel(url) }
}

export function checklistLabel(done: number, total: number): string | null {
  return total > 0 ? `${done}/${total}` : null
}

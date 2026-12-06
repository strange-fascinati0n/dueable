// Pure rules for projects & members. No database or network here.
import { computeRisks } from "@/features/copilot/risk"
import { taskSeries, weekBuckets } from "@/features/home/dashboard"
import { finishedOnTime } from "@/features/insights/service"
import { isOverdue } from "@/features/tasks/service"
import { daysBetween, formatDate, formatFileSize, manilaDay } from "@/lib/format"
import { type SortDir, sortBy } from "@/lib/sort"
import type { MemberRole, ProjectTemplate, TaskStatus } from "@/server/db/schema"

export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const INVITE_LENGTH = 8

/** 8 chars from the unambiguous alphabet. `random` returns [0,1) (injectable for tests). */
export function generateInviteCode(random: () => number = Math.random): string {
  let code = ""
  for (let i = 0; i < INVITE_LENGTH; i++) {
    code += INVITE_ALPHABET[Math.floor(random() * INVITE_ALPHABET.length)]
  }
  return code
}

/** User input → stored form: uppercase, no dash/spaces. Returns null if it can't be a code. */
export function normalizeInviteCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "")
  if (code.length !== INVITE_LENGTH) return null
  for (const ch of code) if (!INVITE_ALPHABET.includes(ch)) return null
  return code
}

/** "K7P4QX2M" → "K7P4-QX2M". */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export const LAST_LEADER_ERROR =
  "A project needs at least one Leader. Make someone else Leader first."
export const NOT_A_MEMBER_ERROR = "You're no longer a member of this project."
export const ARCHIVED_ERROR = "This project is archived."
export const INVALID_INVITE =
  "This invite link isn't valid anymore. Ask your project leader for a new one."
export const CODE_NOT_FOUND = "We couldn't find a project with that code."
export const TOO_MANY_TRIES = "Too many tries. Please wait a few minutes."

export type MemberChange =
  | { kind: "leave"; targetRole: MemberRole }
  | { kind: "remove"; targetRole: MemberRole }
  | { kind: "changeRole"; targetRole: MemberRole; newRole: MemberRole }

/** Would this change leave the project with zero Leaders? */
export function breaksLastLeader(activeLeaderCount: number, change: MemberChange): boolean {
  if (change.targetRole !== "leader") return false
  if (change.kind === "changeRole" && change.newRole === "leader") return false
  return activeLeaderCount <= 1
}

/** Leader-only member actions: a Leader can't remove themselves (they "leave" instead). */
export function canActOnMember(input: {
  actorRole: MemberRole
  actorId: string
  targetId: string
  kind: "remove" | "changeRole"
}): boolean {
  if (input.actorRole !== "leader") return false
  if (input.kind === "remove" && input.actorId === input.targetId) return false
  return true
}

export const JOIN_LIMIT = 10
export const JOIN_WINDOW_MS = 10 * 60 * 1000

export function joinRateLimited(attemptsInWindow: number): boolean {
  return attemptsInWindow >= JOIN_LIMIT
}

/** Progress % = done ÷ all active tasks; null when there are no tasks. */
export function progressPercent(done: number, total: number): number | null {
  if (total <= 0) return null
  return Math.round((done / total) * 100)
}

export type JoinState = { kind: "invalid" } | { kind: "already_member" } | { kind: "can_join" }

export function joinState(input: {
  found: boolean
  inviteEnabled: boolean
  archived: boolean
  alreadyMember: boolean
}): JoinState {
  if (!input.found) return { kind: "invalid" }
  if (input.alreadyMember) return { kind: "already_member" }
  if (!input.inviteEnabled || input.archived) return { kind: "invalid" }
  return { kind: "can_join" }
}

export const ROLE_LABEL: Record<MemberRole, string> = {
  leader: "Leader",
  member: "Member",
  adviser: "Adviser",
}

export const TEMPLATES: Record<
  ProjectTemplate,
  { label: string; description: string; tasks: string[] }
> = {
  thesis: {
    label: "Thesis",
    description: "Chapters, data gathering and defense prep.",
    tasks: [
      "Choose research topic",
      "Write Chapter 1 – Introduction",
      "Write Chapter 2 – Review of Related Literature",
      "Write Chapter 3 – Methodology",
      "Gather and analyze data",
      "Write Chapter 4 – Results and Discussion",
      "Write Chapter 5 – Conclusion and Recommendations",
      "Prepare defense slides",
    ],
  },
  org_event: {
    label: "Org event",
    description: "Plan, promote and report on an event.",
    tasks: [
      "Set event goals and budget",
      "Book the venue",
      "Invite speakers",
      "Prepare program flow",
      "Promote on social media",
      "Prepare certificates and materials",
      "Write post-event report",
    ],
  },
  grant: {
    label: "Grant",
    description: "Prepare and submit a funding proposal.",
    tasks: [
      "Review funder requirements",
      "Draft project summary",
      "Prepare budget",
      "Gather supporting documents",
      "Write narrative report",
      "Submit proposal",
    ],
  },
  blank: { label: "Blank", description: "Start from scratch.", tasks: [] },
}

export function starterTaskLabel(template: ProjectTemplate): string {
  const n = TEMPLATES[template].tasks.length
  return n === 0 ? "No starter tasks" : `${n} starter tasks`
}

/** Where "/" sends a signed-in user. */
export function rootDestination(
  lastProject: { isMember: boolean; archived: boolean; id: string } | null,
) {
  return lastProject && lastProject.isMember && !lastProject.archived
    ? `/p/${lastProject.id}`
    : "/projects"
}

// --- Inactive members (Leaders only) ------------------------------------------------------------

export const INACTIVE_DAYS = 60
export const INACTIVE_LABEL = "Inactive 60+ days"

/**
 * Inactive = no signed-in page view or action for 60+ Manila calendar days. Unknown (null) never
 * counts as inactive.
 */
export function inactiveInfo(
  lastSeenAt: Date | null | undefined,
  now: Date,
): { inactive: false } | { inactive: true; lastActiveDay: string } {
  if (!lastSeenAt) return { inactive: false }
  const lastActiveDay = manilaDay(lastSeenAt)
  if (daysBetween(lastActiveDay, manilaDay(now)) < INACTIVE_DAYS) return { inactive: false }
  return { inactive: true, lastActiveDay }
}

/** Second line under an inactive member's name: date, then open tasks (Members/Leaders only). */
export function inactiveLine(input: {
  lastActiveDay: string
  role: MemberRole
  openTasks: number
}): { text: string; showTasksLink: boolean } {
  const date = `Last active ${formatDate(input.lastActiveDay)}`
  if (input.role === "adviser") return { text: date, showTasksLink: false }
  if (input.openTasks === 0) return { text: `${date} · No open tasks`, showTasksLink: false }
  const tasks = `${input.openTasks} open ${input.openTasks === 1 ? "task" : "tasks"}`
  return { text: `${date} · ${tasks}`, showTasksLink: true }
}

/** Shown to Leaders only, never on the viewer's own row. */
export function showInactive(viewerRole: MemberRole, isSelf: boolean): boolean {
  return viewerRole === "leader" && !isSelf
}

// --- Big picture: status, health, school grouping, Overview -------------------------------
// Pure rules for Your projects (List/Overview) and Home's Project health. Counts only, never names.

export const HEALTH_WINDOW_DAYS = 30
export const HEALTH_WEIGHTS = { progress: 0.4, onTime: 0.4, risk: 0.2 } as const
export const RISK_HIGH_PENALTY = 20
export const RISK_MEDIUM_PENALTY = 5
export const OVERVIEW_WEEKS = 8

export type StatusKind = "archived" | "at_risk" | "on_track"
export type ProjectStatus = { kind: StatusKind; label: string; detail: string | null }

export const STATUS_LABEL: Record<StatusKind, string> = {
  archived: "Archived",
  at_risk: "At risk",
  on_track: "On track",
}

/** Archived wins; ≥ 1 High early warning = At risk; otherwise On track ("No tasks yet" when empty). */
export function projectStatus(input: {
  archived: boolean
  high: number
  totalTasks: number
}): ProjectStatus {
  if (input.archived) return { kind: "archived", label: STATUS_LABEL.archived, detail: null }
  if (input.high > 0) {
    return {
      kind: "at_risk",
      label: STATUS_LABEL.at_risk,
      detail: `${input.high} high ${input.high === 1 ? "risk" : "risks"}`,
    }
  }
  return {
    kind: "on_track",
    label: STATUS_LABEL.on_track,
    detail: input.totalTasks === 0 ? "No tasks yet" : null,
  }
}

export type HealthLevel = "good" | "fair" | "attention"
export const HEALTH_LABEL: Record<HealthLevel, string> = {
  good: "Good",
  fair: "Fair",
  attention: "Needs attention",
}
export const NOT_ENOUGH_DATA = "Not enough data yet"

export type Health = {
  score: number
  level: HealthLevel
  label: string
  /** The three parts, each 0–100 (rounded for display). */
  progress: number
  onTime: number
  risk: number
  /** True when nothing finished in the last 30 days and on-time fell back to progress. */
  onTimeFromProgress: boolean
}

export function healthLevel(score: number): HealthLevel {
  if (score >= 75) return "good"
  if (score >= 50) return "fair"
  return "attention"
}

/** 100 − 20 per High − 5 per Medium, never below 0. */
export function riskPart(high: number, medium: number): number {
  return Math.max(0, 100 - RISK_HIGH_PENALTY * high - RISK_MEDIUM_PENALTY * medium)
}

/**
 * 40% progress (done ÷ all tasks) + 40% on-time rate (last 30 days; progress when nothing finished)
 * + 20% risk part, rounded. Null when the project has no tasks ("Not enough data yet").
 */
export function projectHealth(input: {
  done: number
  total: number
  /** Tasks with a due date finished in the last 30 days, and how many of them on time. */
  finished: number
  onTime: number
  high: number
  medium: number
}): Health | null {
  if (input.total <= 0) return null
  const progress = (input.done / input.total) * 100
  const fromProgress = input.finished <= 0
  const onTime = fromProgress ? progress : (input.onTime / input.finished) * 100
  const risk = riskPart(input.high, input.medium)
  const score = Math.round(
    HEALTH_WEIGHTS.progress * progress +
      HEALTH_WEIGHTS.onTime * onTime +
      HEALTH_WEIGHTS.risk * risk,
  )
  const level = healthLevel(score)
  return {
    score,
    level,
    label: HEALTH_LABEL[level],
    progress: Math.round(progress),
    onTime: Math.round(onTime),
    risk,
    onTimeFromProgress: fromProgress,
  }
}

/** "Project health 72 · Fair" (screen readers and print). */
export function healthText(h: Health | null): string {
  return h ? `Project health ${h.score} · ${h.label}` : `Project health: ${NOT_ENOUGH_DATA}`
}

/** "Progress 64% · On time 80% · Risk score 60/100". */
export function healthParts(h: Health): string {
  return `Progress ${h.progress}% · On time ${h.onTime}% · Risk score ${h.risk}/100`
}

/** Tasks with a due date finished in the last 30 days, and how many on time (Manila day). */
export function onTimeWindow(
  tasks: { status: TaskStatus; dueDate: string | null; completedAt?: Date | null }[],
  now: Date,
  days = HEALTH_WINDOW_DAYS,
): { finished: number; onTime: number } {
  const from = now.getTime() - days * 86_400_000
  let finished = 0
  let onTime = 0
  for (const t of tasks) {
    if (t.status !== "done" || !t.completedAt || !t.dueDate) continue
    const at = t.completedAt.getTime()
    if (at < from || at > now.getTime()) continue
    finished++
    if (finishedOnTime(t.dueDate, t.completedAt)) onTime++
  }
  return { finished, onTime }
}

// --- School and section -------------------------------------------------------------------

/** Matching key: case and extra spaces ignored. */
export function schoolKey(school: string | null | undefined): string {
  return (school ?? "").replace(/\s+/g, " ").trim().toLowerCase()
}

/** "PUP Manila · BSIT 3-1" / "PUP Manila" / "BSIT 3-1" / null. */
export function schoolLine(school: string | null, section: string | null): string | null {
  const parts = [school, section].filter((p): p is string => Boolean(p && p.trim()))
  return parts.length ? parts.join(" · ") : null
}

export const NO_SCHOOL = "No school set"

export type SchoolGroup<T> = { key: string; label: string; rows: T[] }

/**
 * Groups by school when the rows have ≥ 2 different schools (case/spaces ignored); the label is the
 * first spelling seen; "No school set" last. Null = don't group.
 */
export function groupBySchool<T extends { school: string | null }>(
  rows: T[],
): SchoolGroup<T>[] | null {
  const groups = new Map<string, SchoolGroup<T>>()
  for (const r of rows) {
    const key = schoolKey(r.school)
    const g = groups.get(key) ?? { key, label: key ? (r.school ?? "").trim() : NO_SCHOOL, rows: [] }
    g.rows.push(r)
    groups.set(key, g)
  }
  const named = [...groups.values()].filter((g) => g.key)
  if (named.length < 2) return null
  named.sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }))
  const none = groups.get("")
  return none ? [...named, none] : named
}

/** "5 projects · 2 at risk". */
export function groupTotals(rows: { status: ProjectStatus }[]): string {
  const n = rows.length
  const risky = rows.filter((r) => r.status.kind === "at_risk").length
  return `${n} ${n === 1 ? "project" : "projects"} · ${risky} at risk`
}

// --- Overview -----------------------------------------------------------------------------

/** Overview shows only projects the viewer leads or advises (never Member rows). */
export function overviewRows<T extends { role: MemberRole }>(rows: T[]): T[] {
  return rows.filter((r) => r.role === "leader" || r.role === "adviser")
}

export function canSeeOverview(rows: { role: MemberRole }[]): boolean {
  return overviewRows(rows).length > 0
}

export type SummaryTask = {
  id: string
  number: number
  title: string
  status: TaskStatus
  dueDate: string | null
  assigneeId: string | null
  completedAt: Date | null
  createdAt: Date
}
export type SummaryDeliverable = {
  id: string
  title: string
  /** Manila day of the deadline. */
  dueDay: string
  submitted: number
  total: number
  assignees: string[]
}
export type SummaryPerson = { userId: string; role: MemberRole }

export type ProjectSummary = {
  progress: number | null
  totalTasks: number
  /** Overdue open tasks: the whole project, or the viewer's own for Members. */
  overdue: number
  /** Next deadline (Manila day): whole project, or the viewer's own for Members. */
  nextDue: string | null
  high: number
  medium: number
  health: Health | null
  status: ProjectStatus
  /** Tasks done per Manila week, oldest first (last 8 weeks). */
  doneWeeks: { label: string; done: number }[]
}

/**
 * One project's numbers for Your projects. Risk levels use the same rules as Early warnings
 * (decision 84), before anyone's dismissals, so every role sees the same status and health.
 */
export function summarizeProject(input: {
  archived: boolean
  tasks: SummaryTask[]
  deliverables: SummaryDeliverable[]
  people: SummaryPerson[]
  viewer: { id: string; role: MemberRole }
  now: Date
}): ProjectSummary {
  const { tasks, now } = input
  const today = manilaDay(now)
  const risks = computeRisks({
    tasks,
    deliverables: input.deliverables,
    people: input.people.map((p) => ({
      userId: p.userId,
      name: "",
      role: p.role,
      active: true,
      onTimeMonth: 0,
    })),
    phases: [],
    today,
  })
  const high = risks.filter((r) => r.level === "high").length
  const medium = risks.length - high
  const done = tasks.filter((t) => t.status === "done").length
  const own = input.viewer.role === "member"
  const mineTasks = own ? tasks.filter((t) => t.assigneeId === input.viewer.id) : tasks
  const mineDeliverables = own
    ? input.deliverables.filter((d) => d.assignees.includes(input.viewer.id))
    : input.deliverables
  const window = onTimeWindow(tasks, now)
  const weeks = weekBuckets(now, new Date(now.getTime() - 7 * (OVERVIEW_WEEKS - 1) * 86_400_000))
  return {
    progress: progressPercent(done, tasks.length),
    totalTasks: tasks.length,
    overdue: mineTasks.filter((t) => isOverdue(t.dueDate, t.status, today)).length,
    nextDue: nextDeadline(mineTasks, mineDeliverables, today),
    high,
    medium,
    health: projectHealth({ done, total: tasks.length, ...window, high, medium }),
    status: projectStatus({ archived: input.archived, high, totalTasks: tasks.length }),
    doneWeeks: taskSeries(tasks, weeks).points.map((p) => ({ label: p.label, done: p.done })),
  }
}

/** Earliest open task due today or later, or a deliverable still missing submissions. */
export function nextDeadline(
  tasks: { status: TaskStatus; dueDate: string | null }[],
  deliverables: { dueDay: string; submitted: number; total: number }[],
  today: string,
): string | null {
  const days = [
    ...tasks
      .filter((t) => t.status !== "done" && t.dueDate && t.dueDate >= today)
      .map((t) => t.dueDate!),
    ...deliverables.filter((d) => d.submitted < d.total && d.dueDay >= today).map((d) => d.dueDay),
  ].sort()
  return days[0] ?? null
}

/** Screen-reader text for the small weekly bars. */
export function doneWeeksLabel(weeks: { label: string; done: number }[]): string {
  return `Tasks done per week, last ${weeks.length} weeks: ${weeks.map((w) => w.done).join(", ")}`
}

export type OverviewSortKey =
  "name" | "status" | "health" | "progress" | "overdue" | "high" | "next"

const STATUS_RANK: Record<StatusKind, number> = { at_risk: 0, on_track: 1, archived: 2 }

export type SortableProject = {
  name: string
  status: ProjectStatus
  health: Health | null
  progress: number | null
  overdue: number
  high: number
  nextDue: string | null
}

export function sortProjects<T extends SortableProject>(
  rows: T[],
  key: OverviewSortKey,
  dir: SortDir,
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  const value: Record<OverviewSortKey, (r: T) => number | string | null> = {
    name: (r) => r.name,
    status: (r) => STATUS_RANK[r.status.kind],
    health: (r) => r.health?.score ?? null,
    progress: (r) => r.progress,
    overdue: (r) => r.overdue,
    high: (r) => r.high,
    next: (r) => r.nextDue,
  }
  return sortBy(rows, value[key], dir, byName)
}

/** Team › Settings: "This project: 120 MB · Dueable: 2.1 GB of 8 GB used". */
export function storageLine(projectBytes: number, appBytes: number, capBytes: number): string {
  return `This project: ${formatFileSize(projectBytes)} · Dueable: ${formatFileSize(appBytes)} of ${formatFileSize(capBytes)} used`
}

/** Your projects › List: "Files: 120 MB". */
export function filesLine(bytes: number): string {
  return `Files: ${formatFileSize(bytes)}`
}

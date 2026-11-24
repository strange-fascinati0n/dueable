// Delay early warning: pure rules (no database, network or AI). Facts are computed here; the model
// only rewords the top risks. Wording describes tasks and dates, never judges people.
import { addDays, daysBetween, formatShortDate } from "@/lib/format"
import type { MemberRole, TaskStatus } from "@/server/db/schema"

/** Look ahead this many Manila days (overdue items are always included). */
export const WINDOW_DAYS = 14
/** "Due soon" for the high rule (To do, still not started). */
export const SOON_DAYS = 3
/** "Due this week" for the medium rule. */
export const WEEK_DAYS = 7
/** Other open items within ±CLUSTER_SPREAD days of this one that make it high. */
export const CLUSTER_OTHERS = 3
export const CLUSTER_SPREAD = 2
/** The busiest person needs this many more open items than the median to count as heavy. */
export const HEAVY_OVER_MEDIAN = 2
/** Member's own load line: this many open items due within WEEK_DAYS (overdue included). */
export const OVERLOAD_ITEMS = 4
export const TOP_RISKS = 5
export const MAX_CANDIDATES = 2

export type RiskLevel = "high" | "medium"
export type RiskReason =
  | "overdue"
  | "soon_todo"
  | "cluster"
  | "unassigned_soon"
  | "week_todo"
  | "heavy"
  | "deliverable_overdue"
  | "deliverable_soon"

export type RiskTask = {
  id: string
  number: number
  title: string
  status: TaskStatus
  dueDate: string | null
  assigneeId: string | null
}
export type RiskDeliverable = {
  id: string
  title: string
  /** Manila day of the deadline. */
  dueDay: string
  submitted: number
  total: number
}
export type RiskPerson = {
  userId: string
  name: string
  role: MemberRole
  active: boolean
  /** Tasks finished on time in the last 30 days (tie-break only). */
  onTimeMonth: number
}
export type RiskPhase = { name: string; startDate: string; endDate: string }

export type Candidate = { userId: string; name: string; dueInWindow: number }

export type RiskItem = {
  /** "task:<uuid>" or "deliverable:<uuid>": dismissals and AI sentences are keyed by this. */
  key: string
  kind: "task" | "deliverable"
  id: string
  /** Task number (tasks only). */
  number: number | null
  title: string
  status: TaskStatus | null
  dueDate: string
  /** Negative = overdue by that many days. */
  daysLeft: number
  level: RiskLevel
  reasons: RiskReason[]
  assigneeId: string | null
  assigneeName: string | null
  /** Assignee's open items (whole project) and those due within the window. */
  assigneeOpen: number
  assigneeDueNear: number
  /** Phase containing the due date, or "Deliverables". */
  group: string | null
  /** Who could take it (tasks only; never Advisers), up to 2. */
  candidates: Candidate[]
  /** Deliverables only. */
  submitted?: number
  total?: number
}

const LEVEL_RANK: Record<RiskLevel, number> = { high: 0, medium: 1 }

function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Active Leaders/Members (never Advisers): the people who can take tasks. */
export function workers(people: RiskPerson[]): RiskPerson[] {
  return people.filter((p) => p.active && p.role !== "adviser")
}

/** Open tasks with a due date. */
function openDated(tasks: RiskTask[]) {
  return tasks.filter(
    (t): t is RiskTask & { dueDate: string } => t.status !== "done" && Boolean(t.dueDate),
  )
}

/**
 * Who could take a task: active workers other than the assignee with the fewest open items due in
 * the window; ties go to the most on-time this month, then name. Up to 2.
 */
export function candidatesFor(
  assigneeId: string | null,
  people: RiskPerson[],
  tasks: RiskTask[],
  today: string,
): Candidate[] {
  const end = addDays(today, WINDOW_DAYS)
  const dated = openDated(tasks)
  return workers(people)
    .filter((p) => p.userId !== assigneeId)
    .map((p) => ({
      p,
      dueInWindow: dated.filter((t) => t.assigneeId === p.userId && t.dueDate <= end).length,
    }))
    .sort(
      (a, b) =>
        a.dueInWindow - b.dueInWindow ||
        b.p.onTimeMonth - a.p.onTimeMonth ||
        a.p.name.localeCompare(b.p.name),
    )
    .slice(0, MAX_CANDIDATES)
    .map(({ p, dueInWindow }) => ({ userId: p.userId, name: p.name, dueInWindow }))
}

function groupFor(day: string, phases: RiskPhase[]): string | null {
  return phases.find((p) => p.startDate <= day && p.endDate >= day)?.name ?? null
}

/** Every task/deliverable at risk of delay, most urgent first. */
export function computeRisks(input: {
  tasks: RiskTask[]
  deliverables: RiskDeliverable[]
  people: RiskPerson[]
  phases: RiskPhase[]
  today: string
}): RiskItem[] {
  const { tasks, people, phases, today } = input
  const end = addDays(today, WINDOW_DAYS)
  const open = tasks.filter((t) => t.status !== "done")
  const dated = openDated(tasks)
  const names = new Map(people.map((p) => [p.userId, p.name]))
  const active = workers(people)
  const openCount = new Map(active.map((p) => [p.userId, 0]))
  for (const t of open) {
    if (t.assigneeId && openCount.has(t.assigneeId)) {
      openCount.set(t.assigneeId, (openCount.get(t.assigneeId) ?? 0) + 1)
    }
  }
  const counts = [...openCount.values()]
  const top = Math.max(0, ...counts)
  const med = median(counts)
  const heavy = new Set(
    [...openCount.entries()]
      .filter(([, n]) => n > 0 && n === top && n >= med + HEAVY_OVER_MEDIAN)
      .map(([id]) => id),
  )

  const out: RiskItem[] = []
  for (const t of dated) {
    const due = t.dueDate
    if (due > end) continue
    const d = daysBetween(today, due)
    const reasons: RiskReason[] = []
    let level: RiskLevel | null = null
    const high = (r: RiskReason) => {
      reasons.push(r)
      level = "high"
    }
    const medium = (r: RiskReason) => {
      reasons.push(r)
      level ??= "medium"
    }
    if (d < 0) high("overdue")
    if (d >= 0 && d <= SOON_DAYS && t.status === "todo") high("soon_todo")
    if (!t.assigneeId && d <= WEEK_DAYS) high("unassigned_soon")
    const near = t.assigneeId
      ? dated.filter(
          (o) =>
            o.id !== t.id &&
            o.assigneeId === t.assigneeId &&
            Math.abs(daysBetween(due, o.dueDate)) <= CLUSTER_SPREAD,
        ).length
      : 0
    if (near >= CLUSTER_OTHERS) high("cluster")
    if (d > SOON_DAYS && d <= WEEK_DAYS && t.status === "todo") medium("week_todo")
    if (t.assigneeId && heavy.has(t.assigneeId)) medium("heavy")
    if (!level) continue
    out.push({
      key: `task:${t.id}`,
      kind: "task",
      id: t.id,
      number: t.number,
      title: t.title,
      status: t.status,
      dueDate: due,
      daysLeft: d,
      level,
      reasons,
      assigneeId: t.assigneeId,
      assigneeName: t.assigneeId ? (names.get(t.assigneeId) ?? null) : null,
      assigneeOpen: t.assigneeId ? (openCount.get(t.assigneeId) ?? 0) : 0,
      assigneeDueNear: t.assigneeId
        ? dated.filter((o) => o.assigneeId === t.assigneeId && o.dueDate <= end).length
        : 0,
      group: groupFor(due, phases),
      candidates: candidatesFor(t.assigneeId, people, tasks, today),
    })
  }

  for (const v of input.deliverables) {
    const missing = v.total - v.submitted
    if (missing <= 0 || v.dueDay > end) continue
    const d = daysBetween(today, v.dueDay)
    let level: RiskLevel | null = null
    let reason: RiskReason | null = null
    if (d < 0) [level, reason] = ["high", "deliverable_overdue"]
    else if (d <= SOON_DAYS && v.submitted * 2 < v.total)
      [level, reason] = ["high", "deliverable_soon"]
    else if (d <= WEEK_DAYS) [level, reason] = ["medium", "deliverable_soon"]
    if (!level || !reason) continue
    out.push({
      key: `deliverable:${v.id}`,
      kind: "deliverable",
      id: v.id,
      number: null,
      title: v.title,
      status: null,
      dueDate: v.dueDay,
      daysLeft: d,
      level,
      reasons: [reason],
      assigneeId: null,
      assigneeName: null,
      assigneeOpen: 0,
      assigneeDueNear: 0,
      group: "Deliverables",
      candidates: [],
      submitted: v.submitted,
      total: v.total,
    })
  }

  return out.sort(
    (a, b) =>
      LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
      (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0) ||
      (a.number ?? 0) - (b.number ?? 0),
  )
}

/** Without dismissed keys. */
export function visibleRisks(risks: RiskItem[], dismissed: ReadonlySet<string>): RiskItem[] {
  return risks.filter((r) => !dismissed.has(r.key))
}

/** Risks grouped by phase (in first-appearance order); ungrouped last. */
export function groupRisks(risks: RiskItem[]): { group: string | null; items: RiskItem[] }[] {
  const groups = new Map<string | null, RiskItem[]>()
  for (const r of risks) {
    const g = groups.get(r.group) ?? []
    g.push(r)
    groups.set(r.group, g)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === null ? 1 : 0) - (b === null ? 1 : 0))
    .map(([group, items]) => ({ group, items }))
}

// --- Code-only wording (fallback and facts for the model) -------------------------------

function whenText(r: RiskItem, now: Date): string {
  if (r.daysLeft < 0) {
    const n = -r.daysLeft
    return `overdue by ${n} ${n === 1 ? "day" : "days"}`
  }
  if (r.daysLeft === 0) return "due today"
  if (r.daysLeft === 1) return "due tomorrow"
  return `due ${formatShortDate(r.dueDate, now)}`
}

export function riskLabel(r: RiskItem): string {
  return r.kind === "task" ? `#${r.number} "${r.title}"` : `"${r.title}"`
}

/** One plain sentence describing the task and its dates (never judging people). */
export function codeSentence(r: RiskItem, now: Date): string {
  const when = whenText(r, now)
  if (r.kind === "deliverable") {
    return `${riskLabel(r)} is ${when} with ${r.submitted} of ${r.total} submitted.`
  }
  const base = `${riskLabel(r)} is ${when}`
  if (r.reasons.includes("unassigned_soon")) return `${base} and has no one assigned.`
  if (r.reasons.includes("cluster") && r.assigneeName) {
    return `${base}; ${r.assigneeName} has ${r.assigneeDueNear} items due around then.`
  }
  if (r.reasons.includes("soon_todo") || r.reasons.includes("week_todo")) {
    return `${base} and hasn't been started.`
  }
  if (r.reasons.includes("heavy") && r.assigneeName) {
    return `${base}; ${r.assigneeName} has ${r.assigneeOpen} open items.`
  }
  return `${base}.`
}

/** One suggested action (code-only), or null. */
export function codeAction(r: RiskItem): string | null {
  if (r.kind === "deliverable") return "Suggested: remind the people who haven't submitted."
  const c = r.candidates[0]
  if (!r.assigneeId) return c ? `Suggested: assign it to ${c.name}.` : "Suggested: assign it."
  if (c && (r.reasons.includes("cluster") || r.reasons.includes("heavy") || r.daysLeft < 0)) {
    return `Suggested: move #${r.number} to ${c.name}, who has ${c.dueInWindow} due in the next two weeks.`
  }
  if (r.status === "todo") return "Suggested: check in on a start date."
  return null
}

/** Home item: count + top sentence. */
export function homeRiskLine(count: number): string {
  return count === 1 ? "1 item at risk of delay" : `${count} items at risk of delay`
}

/** Member's own load line (code only, no AI), or null when not overloaded. */
export function memberLoadLine(viewerId: string, tasks: RiskTask[], today: string): string | null {
  const end = addDays(today, WEEK_DAYS)
  const mine = openDated(tasks).filter((t) => t.assigneeId === viewerId && t.dueDate <= end)
  if (mine.length < OVERLOAD_ITEMS) return null
  const last = mine
    .map((t) => t.dueDate)
    .sort()
    .at(-1) as string
  const by =
    last === today
      ? "today"
      : last === addDays(today, 1)
        ? "tomorrow"
        : `by ${WEEKDAY_LONG[weekdayOf(last)]}`
  return `You have ${mine.length} items due ${by}. Talk to your Leader if you need help.`
}

const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
function weekdayOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

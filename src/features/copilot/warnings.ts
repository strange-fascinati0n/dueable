// Early warnings (Home card), risk tags (tasks) and who sees what (pure). Levels come from
// computeRisks in risk.ts (decision 72); this file only picks rows and words the reason.
import { formatDate } from "@/lib/format"
import type { TaskStatus } from "@/server/db/schema"
import type { ProjectRole } from "@/server/permissions"
import { type RiskItem, type RiskLevel, TOP_RISKS } from "./risk"

export type Viewer = { id: string; role: ProjectRole }

export const NO_RISKS = "No risks right now."
export const NO_RISKS_MINE = "No risks on your tasks right now."

export function emptyWarningsText(role: ProjectRole): string {
  return role === "member" ? NO_RISKS_MINE : NO_RISKS
}

function plural(n: number, one: string) {
  return `${n} ${n === 1 ? one : `${one}s`}`
}

/** "Overdue by 3 days" / "Due today" / "Due tomorrow" / "Due in 5 days". */
export function whenLine(daysLeft: number): string {
  if (daysLeft < 0) return `Overdue by ${plural(-daysLeft, "day")}`
  if (daysLeft === 0) return "Due today"
  if (daysLeft === 1) return "Due tomorrow"
  return `Due in ${daysLeft} days`
}

/**
 * Why an item is at risk, in plain words about the task and its dates ("Due in 2 days, still To do").
 * Shown only to Leaders, Advisers and the assignee (the load parts are about the assignee).
 */
export function reasonLine(r: RiskItem): string {
  const when = whenLine(r.daysLeft)
  if (r.kind === "deliverable") return `${when}, ${r.submitted ?? 0} of ${r.total ?? 0} submitted`
  if (r.reasons.includes("unassigned_soon")) return `${when}, no one assigned`
  if (r.status === "todo" && (r.reasons.includes("soon_todo") || r.reasons.includes("week_todo"))) {
    return `${when}, still To do`
  }
  if (r.reasons.includes("cluster")) return `${when}, ${r.assigneeDueNear} items due around then`
  if (r.reasons.includes("heavy")) return `${when}, ${r.assigneeOpen} open items on one person`
  if (r.status === "todo") return `${when}, still To do`
  return when
}

/** "Dec 3, 2026" style date of the last check (archived projects). */
export function lastCheckedLine(day: string): string {
  return `Last checked ${formatDate(day)}.`
}

/** Leaders/Advisers see every item; Members only their own tasks. */
export function visibleTo(
  r: { kind: "task" | "deliverable"; assigneeId: string | null },
  viewer: Viewer,
): boolean {
  if (viewer.role !== "member") return true
  return r.kind === "task" && r.assigneeId === viewer.id
}

/** The card's rows: up to 5, High first then nearest due (computeRisks' order), viewer-filtered. */
export function warningRows<T extends { kind: "task" | "deliverable"; assigneeId: string | null }>(
  risks: T[],
  viewer: Viewer,
): { rows: T[]; total: number } {
  const mine = risks.filter((r) => visibleTo(r, viewer))
  return { rows: mine.slice(0, TOP_RISKS), total: mine.length }
}

// --- Task tags --------------------------------------------------------------------------------

export type TaskRisk = { level: RiskLevel; reason: string }
export type TagLevel = RiskLevel | "low"
export type Tag = { level: TagLevel; reason: string | null }

/** Server side: the task risks this viewer may receive (Members: own tasks only). */
export function taskRiskMap(risks: RiskItem[], viewer: Viewer): Record<string, TaskRisk> {
  const out: Record<string, TaskRisk> = {}
  for (const r of risks) {
    if (r.kind !== "task" || !visibleTo(r, viewer)) continue
    out[r.id] = { level: r.level, reason: reasonLine(r) }
  }
  return out
}

/**
 * The tag on a task. Board cards and list rows: High/Medium only, no reason. Panel: also "Low"
 * for any other open task; the reason only for Leaders, Advisers and the assignee. Members see
 * tags on their own tasks only. Done tasks: none.
 */
export function taskTag(
  risk: TaskRisk | undefined,
  task: { status: TaskStatus; assigneeId: string | null },
  viewer: Viewer,
  place: "card" | "panel",
): Tag | null {
  if (task.status === "done") return null
  const own = task.assigneeId === viewer.id
  if (viewer.role === "member" && !own) return null
  const seeReason = place === "panel" && (viewer.role !== "member" || own)
  if (risk) return { level: risk.level, reason: seeReason ? risk.reason : null }
  return place === "panel" ? { level: "low", reason: null } : null
}

/** "Risk: High · Due in 2 days, still To do" / "Risk: Low". */
export function panelTagText(tag: Tag): string {
  const level = tag.level === "high" ? "High" : tag.level === "medium" ? "Medium" : "Low"
  return tag.reason ? `Risk: ${level} · ${tag.reason}` : `Risk: ${level}`
}

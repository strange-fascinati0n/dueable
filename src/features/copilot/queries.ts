import { and, asc, eq, gte, isNull, lt, ne, sql } from "drizzle-orm"
import { env } from "@/env"
import { assistantEnabled } from "@/features/assistant/service"
import { homeTasks } from "@/features/home/queries"
import { projectInsights } from "@/features/insights/queries"
import { listDeliverables } from "@/features/submissions/queries"
import { listPhases } from "@/features/timeline/queries"
import { manilaDay } from "@/lib/format"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  assistantDaily,
  copilotUsage,
  type CopilotFeature,
  type MemberRole,
  projectMember,
  riskBrief,
  riskDismissal,
  task,
  user,
} from "@/server/db/schema"
import type { ProjectContext } from "@/server/project-access"
import { type CopilotBlock, copilotBlocked } from "./budget"
import { MAX_DONE_TITLES, MAX_NEXT, type ReportExtras } from "./report-draft"
import type { RiskDeliverable, RiskPerson, RiskPhase, RiskTask } from "./risk"
import { type BriefData, readBrief } from "./risk-ai"

export type Days = { manila: string; utc: string }

/** Shared Cloudflare config (same account and token as Ask Dueable). */
export function aiConfig() {
  return { accountId: env.CLOUDFLARE_ACCOUNT_ID!.trim(), token: env.CLOUDFLARE_AI_TOKEN!.trim() }
}

export function aiEnabled(): boolean {
  return assistantEnabled(env)
}

/** This project's calls for a feature today + the app-wide neurons today. */
export async function usageFor(projectId: string, feature: CopilotFeature, days: Days) {
  const [mine, app] = await Promise.all([
    db
      .select({ count: copilotUsage.count })
      .from(copilotUsage)
      .where(
        and(
          eq(copilotUsage.projectId, projectId),
          eq(copilotUsage.day, days.manila),
          eq(copilotUsage.feature, feature),
        ),
      ),
    db
      .select({ neurons: assistantDaily.neurons })
      .from(assistantDaily)
      .where(eq(assistantDaily.day, days.utc)),
  ])
  return { used: mine[0]?.count ?? 0, appNeurons: app[0]?.neurons ?? 0 }
}

export async function blockFor(
  ctx: ProjectContext,
  feature: CopilotFeature,
  days: Days,
): Promise<{ block: CopilotBlock | null; used: number }> {
  const u = await usageFor(ctx.project.id, feature, days)
  return {
    block: copilotBlocked({
      feature,
      isDemo: Boolean(ctx.project.isDemo),
      enabled: aiEnabled(),
      ...u,
    }),
    used: u.used,
  }
}

/** After a successful model call only: +1 for the project/feature and the shared app budget. */
export async function recordCopilotUse(
  projectId: string,
  feature: CopilotFeature,
  days: Days,
  neurons: number,
) {
  await Promise.all([
    db
      .insert(copilotUsage)
      .values({ projectId, day: days.manila, feature, count: 1 })
      .onConflictDoUpdate({
        target: [copilotUsage.projectId, copilotUsage.day, copilotUsage.feature],
        set: { count: sql`${copilotUsage.count} + 1`, updatedAt: new Date() },
      }),
    db
      .insert(assistantDaily)
      .values({ day: days.utc, copilotCalls: 1, neurons })
      .onConflictDoUpdate({
        target: assistantDaily.day,
        set: {
          copilotCalls: sql`${assistantDaily.copilotCalls} + 1`,
          neurons: sql`${assistantDaily.neurons} + ${neurons}`,
          updatedAt: new Date(),
        },
      }),
  ])
}

// --- Risk brief --------------------------------------------------------------------------

export type StoredBrief = { data: BriefData | null; ai: boolean; updatedAt: Date; resting: boolean }

export async function loadBrief(projectId: string, day: string): Promise<StoredBrief | null> {
  const [row] = await db
    .select({ data: riskBrief.data, ai: riskBrief.ai, updatedAt: riskBrief.updatedAt })
    .from(riskBrief)
    .where(and(eq(riskBrief.projectId, projectId), eq(riskBrief.day, day)))
  if (!row) return null
  const data = readBrief(row.data)
  const resting = Boolean((row.data as { resting?: boolean } | null)?.resting)
  return { data, ai: row.ai, updatedAt: row.updatedAt, resting }
}

/** The newest stored brief (archived projects show their last one). */
export async function latestBrief(projectId: string): Promise<StoredBrief | null> {
  const [row] = await db
    .select({ data: riskBrief.data, ai: riskBrief.ai, updatedAt: riskBrief.updatedAt })
    .from(riskBrief)
    .where(eq(riskBrief.projectId, projectId))
    .orderBy(sql`${riskBrief.day} desc`)
    .limit(1)
  if (!row) return null
  return {
    data: readBrief(row.data),
    ai: row.ai,
    updatedAt: row.updatedAt,
    resting: Boolean((row.data as { resting?: boolean } | null)?.resting),
  }
}

/** Insert today's (code-only) row; true only for the one request that created it. */
export async function claimBrief(projectId: string, day: string, data: BriefData) {
  const rows = await db
    .insert(riskBrief)
    .values({ projectId, day, data, ai: false })
    .onConflictDoNothing()
    .returning({ id: riskBrief.id })
  return rows.length > 0
}

export async function saveBrief(
  projectId: string,
  day: string,
  data: BriefData & { resting?: boolean },
  ai: boolean,
) {
  await db
    .insert(riskBrief)
    .values({ projectId, day, data, ai })
    .onConflictDoUpdate({
      target: [riskBrief.projectId, riskBrief.day],
      set: { data, ai, updatedAt: new Date() },
    })
}

export async function dismissedKeys(projectId: string, userId: string, day: string) {
  const rows = await db
    .select({ key: riskDismissal.riskKey })
    .from(riskDismissal)
    .where(
      and(
        eq(riskDismissal.projectId, projectId),
        eq(riskDismissal.userId, userId),
        eq(riskDismissal.day, day),
      ),
    )
  return new Set(rows.map((r) => r.key))
}

export async function addDismissal(projectId: string, userId: string, day: string, key: string) {
  await db
    .insert(riskDismissal)
    .values({ projectId, userId, day, riskKey: key })
    .onConflictDoNothing()
}

export type RiskInputs = {
  tasks: RiskTask[]
  deliverables: RiskDeliverable[]
  people: RiskPerson[]
  phases: RiskPhase[]
}

/** "Benz (Benedicto Villanueva)" (Leader/Adviser Insights rows) → "Benz". */
export function shortName(name: string): string {
  return name.replace(/ \([^()]*\)$/, "") || name
}

/** Inputs from rows a page already loaded (Leader/Adviser view). */
export function toRiskInputs(input: {
  tasks: RiskTask[]
  deliverables: { id: string; title: string; dueAt: Date; submitted: number; total: number }[]
  phases: RiskPhase[]
  rows: { userId: string; name: string; role: RiskPerson["role"]; c: { onTime: number } }[]
}): RiskInputs {
  return {
    tasks: input.tasks.map((t) => ({
      id: t.id,
      number: t.number,
      title: t.title,
      status: t.status,
      dueDate: t.dueDate,
      assigneeId: t.assigneeId,
    })),
    deliverables: input.deliverables.map((d) => ({
      id: d.id,
      title: d.title,
      dueDay: manilaDay(d.dueAt),
      submitted: d.submitted,
      total: d.total,
    })),
    // Insights rows for Leaders/Advisers: active Leaders and Members only (never Advisers).
    people: input.rows.map((r) => ({
      userId: r.userId,
      name: shortName(r.name),
      role: r.role,
      active: true,
      onTimeMonth: r.c.onTime,
    })),
    phases: input.phases.map((p) => ({
      name: p.name,
      startDate: p.startDate,
      endDate: p.endDate,
    })),
  }
}

/** Everything the risk rules need (Leader/Adviser view; nicknames only). */
export async function loadRiskInputs(ctx: ProjectContext, now: Date): Promise<RiskInputs> {
  const id = ctx.project.id
  const viewer = { id: ctx.user.id, role: ctx.role }
  const [tasks, deliverables, phases, insights] = await Promise.all([
    homeTasks(id),
    listDeliverables(id, viewer),
    listPhases(id),
    projectInsights(id, { id: ctx.user.id, seeAll: true }, "30d", now),
  ])
  return toRiskInputs({ tasks, deliverables, phases, rows: insights.rows })
}

/**
 * Lighter inputs (no Insights query) for task tags, Members' Early warnings and the risk bell.
 * Levels match loadRiskInputs (on-time counts only break ties between candidates).
 */
export async function loadRiskInputsLite(
  projectId: string,
  viewer: { id: string; role: MemberRole },
): Promise<RiskInputs> {
  const [tasks, deliverables, phases, people] = await Promise.all([
    homeTasks(projectId),
    listDeliverables(projectId, viewer),
    listPhases(projectId),
    db
      .select({ userId: projectMember.userId, name: personName(user), role: projectMember.role })
      .from(projectMember)
      .innerJoin(user, eq(user.id, projectMember.userId))
      .where(
        and(
          eq(projectMember.projectId, projectId),
          isNull(projectMember.removedAt),
          ne(projectMember.role, "adviser"),
        ),
      ),
  ])
  return toRiskInputs({
    tasks,
    deliverables,
    phases,
    rows: people.map((p) => ({ ...p, c: { onTime: 0 } })),
  })
}

/** Report draft extras: titles of tasks done in the range, and the next open deadlines. */
export async function reportExtras(
  projectId: string,
  bounds: { from: Date; to: Date },
  today: string,
): Promise<ReportExtras> {
  const base = and(eq(task.projectId, projectId), isNull(task.archivedAt))
  const [done, next] = await Promise.all([
    db
      .select({ title: task.title, assigneeId: task.assigneeId })
      .from(task)
      .where(
        and(
          base,
          eq(task.status, "done"),
          gte(task.completedAt, bounds.from),
          lt(task.completedAt, bounds.to),
        ),
      )
      .orderBy(asc(task.completedAt))
      .limit(MAX_DONE_TITLES),
    db
      .select({ title: task.title, dueDate: task.dueDate, assigneeId: task.assigneeId })
      .from(task)
      .where(and(base, ne(task.status, "done"), gte(task.dueDate, today)))
      .orderBy(asc(task.dueDate), asc(task.number))
      .limit(MAX_NEXT),
  ])
  return {
    doneTitles: done.map((d) => d.title),
    doneAssigneeIds: done.map((d) => d.assigneeId),
    next: next.map((n) => ({
      title: n.title,
      dueDate: n.dueDate as string,
      assigneeId: n.assigneeId,
    })),
  }
}

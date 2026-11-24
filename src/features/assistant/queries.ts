import { displayName } from "@/features/profile/service"
import { and, eq, isNotNull, isNull, sql, sum } from "drizzle-orm"
import { listDeliverables } from "@/features/submissions/queries"
import { homeTasks, reviewQueue } from "@/features/home/queries"
import { projectInsights, projectPeople } from "@/features/insights/queries"
import { listMeetings } from "@/features/meetings/queries"
import { listPhases } from "@/features/timeline/queries"
import { loadBrief } from "@/features/copilot/queries"
import { manilaToday } from "@/lib/format"
import { db } from "@/server/db"
import { assistantDaily, assistantUsage } from "@/server/db/schema"
import type { ProjectContext } from "@/server/project-access"
import { can } from "@/server/permissions"
import { APP_DAILY_NEURONS, type ContextInput } from "./service"

export type Who = { userId: string; sessionId: string | null }
export type Days = { manila: string; utc: string }

/** Today's counts behind the limits (one round trip each, run in parallel). */
export async function loadCounts(who: Who, days: Days) {
  const [mine, demo, app] = await Promise.all([
    db
      .select({ count: assistantUsage.count })
      .from(assistantUsage)
      .where(
        and(
          eq(assistantUsage.userId, who.userId),
          eq(assistantUsage.day, days.manila),
          who.sessionId
            ? eq(assistantUsage.sessionId, who.sessionId)
            : isNull(assistantUsage.sessionId),
        ),
      ),
    who.sessionId
      ? db
          .select({ total: sum(assistantUsage.count).mapWith(Number) })
          .from(assistantUsage)
          .where(
            and(
              eq(assistantUsage.userId, who.userId),
              eq(assistantUsage.day, days.manila),
              isNotNull(assistantUsage.sessionId),
            ),
          )
      : Promise.resolve([{ total: 0 }]),
    db
      .select({ neurons: assistantDaily.neurons })
      .from(assistantDaily)
      .where(eq(assistantDaily.day, days.utc)),
  ])
  return {
    used: mine[0]?.count ?? 0,
    demoTotal: demo[0]?.total ?? 0,
    appNeurons: app[0]?.neurons ?? 0,
  }
}

/** After a successful model call only: +1 for the person (demo: session) and the app budget. */
export async function recordUse(who: Who, days: Days, neurons: number) {
  const inc = { count: sql`${assistantUsage.count} + 1`, updatedAt: new Date() }
  await Promise.all([
    who.sessionId
      ? db
          .insert(assistantUsage)
          .values({ userId: who.userId, sessionId: who.sessionId, day: days.manila, count: 1 })
          .onConflictDoUpdate({
            target: [assistantUsage.sessionId, assistantUsage.day],
            targetWhere: sql`${assistantUsage.sessionId} is not null`,
            set: inc,
          })
      : db
          .insert(assistantUsage)
          .values({ userId: who.userId, day: days.manila, count: 1 })
          .onConflictDoUpdate({
            target: [assistantUsage.userId, assistantUsage.day],
            targetWhere: sql`${assistantUsage.sessionId} is null`,
            set: inc,
          }),
    db
      .insert(assistantDaily)
      .values({ day: days.utc, questions: 1, neurons })
      .onConflictDoUpdate({
        target: assistantDaily.day,
        set: {
          questions: sql`${assistantDaily.questions} + 1`,
          neurons: sql`${assistantDaily.neurons} + ${neurons}`,
          updatedAt: new Date(),
        },
      }),
  ])
}

/** Cloudflare said the free allocation is used up: stop calling until the next UTC day. */
export async function markAppFull(day: string) {
  await db
    .insert(assistantDaily)
    .values({ day, neurons: APP_DAILY_NEURONS })
    .onConflictDoUpdate({
      target: assistantDaily.day,
      set: {
        neurons: sql`greatest(${assistantDaily.neurons}, ${APP_DAILY_NEURONS})`,
        updatedAt: new Date(),
      },
    })
}

/**
 * Everything the context builder may use, from the existing role-filtered queries (called, not
 * changed). Members get the review queue empty and only their own Insights row.
 */
export async function loadAssistantData(
  ctx: ProjectContext,
  now: Date,
): Promise<Omit<ContextInput, "now">> {
  const projectId = ctx.project.id
  const viewer = { id: ctx.user.id, role: ctx.role }
  const seeAll = can(ctx.role, "insights.viewAll")
  const [tasks, people, deliverables, reviews, meetings, phases, insights, brief] =
    await Promise.all([
      homeTasks(projectId),
      // Leaders/Advisers may ask by nickname or full name.
      projectPeople(projectId, { full: seeAll }),
      listDeliverables(projectId, viewer),
      ctx.role === "member" ? Promise.resolve([]) : reviewQueue(projectId),
      listMeetings(projectId, ctx.user.id),
      listPhases(projectId),
      projectInsights(projectId, { id: ctx.user.id, seeAll }, "30d", now),
      can(ctx.role, "copilot.risks.view")
        ? loadBrief(projectId, manilaToday(now))
        : Promise.resolve(null),
    ])
  return {
    role: ctx.role,
    me: { id: ctx.user.id, name: displayName(ctx.user) },
    project: { id: projectId, name: ctx.project.name, archived: Boolean(ctx.project.archivedAt) },
    tasks: tasks.map((t) => ({
      number: t.number,
      title: t.title,
      status: t.status,
      dueDate: t.dueDate,
      assigneeId: t.assigneeId,
    })),
    people,
    deliverables: deliverables.map((d) => ({
      id: d.id,
      title: d.title,
      dueAt: d.dueAt,
      submitted: d.submitted,
      total: d.total,
      toReview: d.toReview,
      assignedToMe: d.assignedToMe,
      myStatus: d.myStatus,
    })),
    reviews: reviews.map((r) => ({
      deliverableId: r.deliverableId,
      deliverableTitle: r.deliverableTitle,
      submitterName: r.submitterName,
    })),
    meetings: meetings.map((m) => ({
      id: m.id,
      title: m.title,
      startsAt: m.startsAt,
      endsAt: m.endsAt,
      meetingUrl: m.meetingUrl,
      cancelledAt: m.cancelledAt,
    })),
    phases: phases.map((p) => ({ name: p.name, startDate: p.startDate, endDate: p.endDate })),
    insightRows: insights.rows.map((r) => ({
      userId: r.userId,
      name: r.name,
      role: r.role,
      c: r.c,
    })),
    risks: brief?.data?.sentences.map((x) => x.text) ?? [],
  }
}

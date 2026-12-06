import { displayName } from "@/features/profile/service"
import { and, asc, desc, eq, isNotNull, isNull, lt, lte, ne, sql, sum } from "drizzle-orm"
import { listDeliverables } from "@/features/submissions/queries"
import { homeTasks, reviewQueue } from "@/features/home/queries"
import { projectInsights, projectPeople } from "@/features/insights/queries"
import { listMeetings } from "@/features/meetings/queries"
import { listPhases } from "@/features/timeline/queries"
import { loadBrief } from "@/features/copilot/queries"
import { aiSafeBriefTexts } from "@/features/copilot/ai-filter"
import { manilaToday } from "@/lib/format"
import { db } from "@/server/db"
import {
  assistantDaily,
  assistantMessage,
  assistantUsage,
  meeting,
  meetingDecision,
  type SavedSuggestion,
} from "@/server/db/schema"
import type { ProjectContext } from "@/server/project-access"
import { can } from "@/server/permissions"
import {
  APP_DAILY_NEURONS,
  type ContextInput,
  HISTORY_PAGE,
  MAX_DECISIONS,
  MAX_MINUTES,
  MAX_TURNS,
} from "./service"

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

/**
 * After a successful model call only: +1 for the person (demo: session) and the app budget.
 * Returns the app's question count for the UTC day (1 = the day's first question).
 */
export async function recordUse(who: Who, days: Days, neurons: number): Promise<number> {
  const inc = { count: sql`${assistantUsage.count} + 1`, updatedAt: new Date() }
  const [, daily] = await Promise.all([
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
      })
      .returning({ questions: assistantDaily.questions }),
  ])
  return daily[0]?.questions ?? 0
}

// --- History (always scoped to the signed-in person AND the project) ----------------------

export type HistoryMessage = {
  id: string
  role: "user" | "assistant"
  text: string
  suggestions: SavedSuggestion[]
}

const mine = (userId: string, projectId: string) =>
  and(eq(assistantMessage.userId, userId), eq(assistantMessage.projectId, projectId))

/** A page of the person's conversation, oldest → newest; `before` = oldest id already shown. */
export async function loadHistory(
  userId: string,
  projectId: string,
  before?: string,
): Promise<{ messages: HistoryMessage[]; more: boolean }> {
  let cursor: { id: string; createdAt: Date } | undefined
  if (before) {
    ;[cursor] = await db
      .select({ id: assistantMessage.id, createdAt: assistantMessage.createdAt })
      .from(assistantMessage)
      .where(and(mine(userId, projectId), eq(assistantMessage.id, before)))
    if (!cursor) return { messages: [], more: false }
  }
  const rows = await db
    .select({
      id: assistantMessage.id,
      role: assistantMessage.role,
      text: assistantMessage.text,
      suggestions: assistantMessage.suggestions,
    })
    .from(assistantMessage)
    .where(
      and(
        mine(userId, projectId),
        cursor
          ? sql`(${assistantMessage.createdAt}, ${assistantMessage.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(assistantMessage.createdAt), desc(assistantMessage.id))
    .limit(HISTORY_PAGE + 1)
  return { messages: rows.slice(0, HISTORY_PAGE).reverse(), more: rows.length > HISTORY_PAGE }
}

/** The person's latest saved messages for the model (newest first; the service orders them). */
export async function lastTurns(userId: string, projectId: string) {
  return db
    .select({
      role: assistantMessage.role,
      text: assistantMessage.text,
      createdAt: assistantMessage.createdAt,
    })
    .from(assistantMessage)
    .where(mine(userId, projectId))
    .orderBy(desc(assistantMessage.createdAt), desc(assistantMessage.id))
    .limit(MAX_TURNS)
}

/** One successful exchange; the answer is 1 ms later so the pair always sorts question first. */
export async function saveExchange(
  userId: string,
  projectId: string,
  question: string,
  answer: string,
  suggestions: SavedSuggestion[],
  now: Date,
): Promise<{ questionId: string; answerId: string }> {
  const rows = await db
    .insert(assistantMessage)
    .values([
      { userId, projectId, role: "user", text: question, createdAt: now, updatedAt: now },
      {
        userId,
        projectId,
        role: "assistant",
        text: answer,
        suggestions,
        createdAt: new Date(now.getTime() + 1),
        updatedAt: now,
      },
    ])
    .returning({ id: assistantMessage.id, role: assistantMessage.role })
  return {
    questionId: rows.find((r) => r.role === "user")!.id,
    answerId: rows.find((r) => r.role === "assistant")!.id,
  }
}

export async function clearHistory(userId: string, projectId: string) {
  await db.delete(assistantMessage).where(mine(userId, projectId))
}

/** The person's own messages older than the cutoff (on opening the panel). */
export async function purgeOwn(userId: string, projectId: string, cutoff: Date) {
  await db
    .delete(assistantMessage)
    .where(and(mine(userId, projectId), lt(assistantMessage.createdAt, cutoff)))
}

/** App-wide sweep (once per UTC day, after the day's first question). */
export async function purgeAll(cutoff: Date) {
  await db.delete(assistantMessage).where(lt(assistantMessage.createdAt, cutoff))
}

// --- Decisions and minutes for the context ------------------------------------------------

/** Newest decisions (live decision, live meeting), newest meeting first. */
async function contextDecisions(projectId: string) {
  return db
    .select({
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      startsAt: meeting.startsAt,
      text: meetingDecision.text,
    })
    .from(meetingDecision)
    .innerJoin(meeting, eq(meeting.id, meetingDecision.meetingId))
    .where(
      and(
        eq(meetingDecision.projectId, projectId),
        eq(meeting.projectId, projectId),
        isNull(meetingDecision.archivedAt),
        isNull(meeting.archivedAt),
      ),
    )
    .orderBy(desc(meeting.startsAt), asc(meetingDecision.position), asc(meetingDecision.createdAt))
    .limit(MAX_DECISIONS)
}

/** Minutes of the latest ended, not-cancelled meetings that have minutes (only the start read). */
async function contextMinutes(projectId: string, now: Date) {
  return db
    .select({
      meetingId: meeting.id,
      title: meeting.title,
      startsAt: meeting.startsAt,
      minutes: sql<string>`left(${meeting.minutes}, 2000)`,
    })
    .from(meeting)
    .where(
      and(
        eq(meeting.projectId, projectId),
        isNull(meeting.archivedAt),
        isNull(meeting.cancelledAt),
        lte(meeting.endsAt, now),
        ne(sql`btrim(${meeting.minutes})`, ""),
      ),
    )
    .orderBy(desc(meeting.startsAt))
    .limit(MAX_MINUTES)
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
  optedOut: ReadonlySet<string> = new Set(),
): Promise<Omit<ContextInput, "now">> {
  const projectId = ctx.project.id
  const viewer = { id: ctx.user.id, role: ctx.role }
  const seeAll = can(ctx.role, "insights.viewAll")
  const [
    tasks,
    people,
    deliverables,
    reviews,
    meetings,
    phases,
    insights,
    brief,
    decisions,
    minutes,
  ] = await Promise.all([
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
    contextDecisions(projectId),
    contextMinutes(projectId, now),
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
      submitterId: r.submitterId,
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
    risks: aiSafeBriefTexts(brief?.data, optedOut),
    decisions,
    minutes,
  }
}

import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  sql,
} from "drizzle-orm"
import { env } from "@/env"
import { isReadOnly } from "@/features/maintenance/service"
import { alias } from "drizzle-orm/pg-core"
import { dismissedKeys, loadRiskInputsLite } from "@/features/copilot/queries"
import { computeRisks } from "@/features/copilot/risk"
import { reasonLine } from "@/features/copilot/warnings"
import { mutedFor } from "@/features/privacy/queries"
import { dropMuted } from "@/features/privacy/service"
import { addDays, manilaMidnight, manilaToday } from "@/lib/format"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  deliverable,
  deliverableAssignee,
  meeting,
  notification,
  notificationCheck,
  project,
  projectMember,
  submission,
  task,
  user,
} from "@/server/db/schema"
import {
  DELIVERABLE_SOON_MS,
  dueReminders,
  type NewNotification,
  OVERDUE_BACKLOG_DAYS,
  PANEL_DAYS,
  PANEL_LIMIT,
  riskHighRows,
  shouldRunDueCheck,
} from "./service"

const DAY_MS = 86_400_000
const actor = alias(user, "actor")

/**
 * Account-level rows (no project), or rows from projects where the recipient is still an active
 * member.
 */
const visible = sql`("notification"."project_id" is null or exists (
  select 1 from "project_member" pm
  where pm.project_id = "notification"."project_id"
    and pm.user_id = "notification"."user_id"
    and pm.removed_at is null))`

function since(now: Date) {
  return new Date(now.getTime() - PANEL_DAYS * DAY_MS)
}

/** The bell list: own rows, last 30 days, max 50, newest first. */
export async function listNotifications(userId: string, now: Date = new Date()) {
  return db
    .select({
      id: notification.id,
      kind: notification.kind,
      projectId: notification.projectId,
      projectName: project.name,
      taskId: notification.taskId,
      deliverableId: notification.deliverableId,
      meetingId: notification.meetingId,
      actorId: notification.actorId,
      actorName: personName(actor),
      payload: notification.payload,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
    })
    .from(notification)
    .leftJoin(project, eq(project.id, notification.projectId))
    .leftJoin(actor, eq(actor.id, notification.actorId))
    .where(and(eq(notification.userId, userId), gte(notification.createdAt, since(now)), visible))
    .orderBy(desc(notification.createdAt))
    .limit(PANEL_LIMIT)
}

/** Unread rows in the same window the bell shows. */
export async function unreadCount(userId: string, now: Date = new Date()): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(notification)
    .where(
      and(
        visible,
        eq(notification.userId, userId),
        isNull(notification.readAt),
        gte(notification.createdAt, since(now)),
      ),
    )
  return Number(row?.n ?? 0)
}

/**
 * risk_high bells (decision 84): computed with the same rules as Early warnings, in each active
 * project where the user is a Leader or Member. A failure here only skips the risk bells.
 */
async function riskBells(userId: string, today: string): Promise<NewNotification[]> {
  try {
    const memberships = await db
      .select({ projectId: projectMember.projectId, role: projectMember.role })
      .from(projectMember)
      .innerJoin(project, eq(project.id, projectMember.projectId))
      .where(
        and(
          eq(projectMember.userId, userId),
          isNull(projectMember.removedAt),
          isNull(project.archivedAt),
          ne(projectMember.role, "adviser"),
        ),
      )
    const out: NewNotification[] = []
    for (const m of memberships) {
      const viewer = { id: userId, role: m.role }
      const [inputs, dismissed] = await Promise.all([
        loadRiskInputsLite(m.projectId, viewer),
        dismissedKeys(m.projectId, userId, today),
      ])
      const risks = computeRisks({ ...inputs, today }).map((r) => ({ ...r, reason: reasonLine(r) }))
      out.push(...riskHighRows({ userId, role: m.role, projectId: m.projectId, risks, dismissed }))
    }
    return out
  } catch (e) {
    console.error("[notifications] risk check failed", e instanceof Error ? e.name : "unknown")
    return []
  }
}

/**
 * Lazy "due soon" / "overdue" reminders for the current user only, at most once per Manila day.
 * Never throws: a failed check just means no new reminders this time.
 */
export async function ensureDueReminders(userId: string, now: Date = new Date()): Promise<void> {
  if (isReadOnly(env)) return // Read-only mode: no new reminders until it's off.
  try {
    const today = manilaToday(now)
    const [last] = await db
      .select({ day: notificationCheck.day })
      .from(notificationCheck)
      .where(eq(notificationCheck.userId, userId))
    if (!shouldRunDueCheck(last?.day ?? null, today)) return
    const claimed = await db
      .insert(notificationCheck)
      .values({ userId, day: today })
      .onConflictDoUpdate({
        target: notificationCheck.userId,
        set: { day: today },
        setWhere: sql`${notificationCheck.day} < ${today}`,
      })
      .returning({ id: notificationCheck.id })
    if (claimed.length === 0) return

    const mine = and(
      eq(projectMember.userId, userId),
      isNull(projectMember.removedAt),
      isNull(project.archivedAt),
    )
    const tasks = await db
      .select({
        id: task.id,
        projectId: task.projectId,
        number: task.number,
        title: task.title,
        status: task.status,
        dueDate: task.dueDate,
      })
      .from(task)
      .innerJoin(project, eq(project.id, task.projectId))
      .innerJoin(projectMember, eq(projectMember.projectId, task.projectId))
      .where(
        and(
          mine,
          eq(task.assigneeId, userId),
          isNull(task.archivedAt),
          ne(task.status, "done"),
          isNotNull(task.dueDate),
          gte(task.dueDate, addDays(today, -OVERDUE_BACKLOG_DAYS)),
          lte(task.dueDate, addDays(today, 1)),
        ),
      )

    const candidates = await db
      .select({
        id: deliverable.id,
        projectId: deliverable.projectId,
        title: deliverable.title,
        dueAt: deliverable.dueAt,
        assignMode: deliverable.assignMode,
        role: projectMember.role,
      })
      .from(deliverable)
      .innerJoin(project, eq(project.id, deliverable.projectId))
      .innerJoin(projectMember, eq(projectMember.projectId, deliverable.projectId))
      .where(
        and(
          mine,
          isNull(deliverable.archivedAt),
          gte(deliverable.dueAt, new Date(now.getTime() - OVERDUE_BACKLOG_DAYS * DAY_MS)),
          lte(deliverable.dueAt, new Date(now.getTime() + DELIVERABLE_SOON_MS)),
        ),
      )
    const ids = candidates.map((d) => d.id)
    const [selected, submitted] = ids.length
      ? await Promise.all([
          db
            .select({ id: deliverableAssignee.deliverableId })
            .from(deliverableAssignee)
            .where(
              and(
                inArray(deliverableAssignee.deliverableId, ids),
                eq(deliverableAssignee.userId, userId),
              ),
            ),
          db
            .select({ id: submission.deliverableId })
            .from(submission)
            .where(and(inArray(submission.deliverableId, ids), eq(submission.submitterId, userId))),
        ])
      : [[], []]
    const selectedIds = new Set(selected.map((r) => r.id))
    const submittedIds = new Set(submitted.map((r) => r.id))
    const deliverables = candidates
      .filter((d) =>
        d.assignMode === "all_members"
          ? d.role === "member"
          : d.role !== "adviser" && selectedIds.has(d.id),
      )
      .map((d) => ({ ...d, submitted: submittedIds.has(d.id) }))

    const meetings = await db
      .select({
        id: meeting.id,
        projectId: meeting.projectId,
        title: meeting.title,
        startsAt: meeting.startsAt,
        endsAt: meeting.endsAt,
      })
      .from(meeting)
      .innerJoin(project, eq(project.id, meeting.projectId))
      .innerJoin(projectMember, eq(projectMember.projectId, meeting.projectId))
      .where(
        and(
          mine,
          isNull(meeting.archivedAt),
          isNull(meeting.cancelledAt),
          gte(meeting.startsAt, manilaMidnight(today)),
          lt(meeting.startsAt, manilaMidnight(addDays(today, 1))),
        ),
      )

    const rows = dropMuted(
      [
        ...dueReminders({ userId, tasks, deliverables, meetings, now }),
        ...(await riskBells(userId, today)),
      ],
      await mutedFor([userId]),
    )
    if (rows.length === 0) return
    await db
      .insert(notification)
      .values(rows)
      .onConflictDoNothing({ target: [notification.userId, notification.dedupeKey] })
  } catch (e) {
    console.error(
      "[notifications] due check failed",
      e instanceof Error ? e.name : "unknown",
      (e as { code?: string })?.code ?? "",
    )
  }
}

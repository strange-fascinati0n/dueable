import { displayName } from "@/features/profile/service"
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm"
import { loadAttendanceData } from "@/features/meetings/queries"
import { attendanceRates } from "@/features/meetings/service"
import { assigneesFor } from "@/features/submissions/service"
import { manilaToday } from "@/lib/format"
import { db } from "@/server/db"
import {
  deliverable,
  deliverableAssignee,
  projectMember,
  submission,
  task,
  taskComment,
  user,
  type MemberRole,
} from "@/server/db/schema"
import {
  type Contribution,
  contribution,
  hasWork,
  type InsightData,
  isEmptyProject,
  type Range,
  rangeStart,
  type WorkloadBar,
  workloadBars,
} from "./service"

export type InsightPerson = { userId: string; name: string; role: MemberRole; active: boolean }

/**
 * Everyone who was ever in the project; an active row wins over older removed rows. Names are
 * nicknames; `full` (Leader/Adviser grading screens) shows "Nickname (Full name)".
 */
export async function projectPeople(
  projectId: string,
  opts: { full?: boolean } = {},
): Promise<InsightPerson[]> {
  const rows = await db
    .select({
      userId: projectMember.userId,
      googleName: user.name,
      nickname: user.nickname,
      role: projectMember.role,
      removedAt: projectMember.removedAt,
      joinedAt: projectMember.joinedAt,
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(eq(projectMember.projectId, projectId))
    .orderBy(asc(projectMember.joinedAt))
  const byUser = new Map<string, InsightPerson>()
  for (const r of rows) {
    const prev = byUser.get(r.userId)
    if (prev?.active) continue
    byUser.set(r.userId, {
      userId: r.userId,
      name: displayName({ name: r.googleName, nickname: r.nickname }, opts),
      role: r.role,
      active: !r.removedAt,
    })
  }
  return [...byUser.values()]
}

/** Raw rows behind the numbers (server only; never sent to the client as-is). */
export async function loadInsightData(
  projectId: string,
  people: InsightPerson[],
): Promise<InsightData & { taskCount: number; deliverableCount: number }> {
  const [tasks, deliverables, comments] = await Promise.all([
    db
      .select({
        assigneeId: task.assigneeId,
        status: task.status,
        dueDate: task.dueDate,
        completedAt: task.completedAt,
        createdAt: task.createdAt,
      })
      .from(task)
      .where(and(eq(task.projectId, projectId), isNull(task.archivedAt))),
    db
      .select({ id: deliverable.id, dueAt: deliverable.dueAt, assignMode: deliverable.assignMode })
      .from(deliverable)
      .where(and(eq(deliverable.projectId, projectId), isNull(deliverable.archivedAt))),
    db
      .select({ authorId: taskComment.authorId, createdAt: taskComment.createdAt })
      .from(taskComment)
      .innerJoin(task, eq(task.id, taskComment.taskId))
      .where(
        and(eq(task.projectId, projectId), isNull(task.archivedAt), isNull(taskComment.archivedAt)),
      ),
  ])
  const ids = deliverables.map((d) => d.id)
  const [selected, subs] = ids.length
    ? await Promise.all([
        db
          .select({
            deliverableId: deliverableAssignee.deliverableId,
            userId: deliverableAssignee.userId,
          })
          .from(deliverableAssignee)
          .where(inArray(deliverableAssignee.deliverableId, ids)),
        db
          .select({
            deliverableId: submission.deliverableId,
            submitterId: submission.submitterId,
            status: submission.status,
            firstAt: sql<
              number | null
            >`(select (extract(epoch from min(sv.submitted_at)) * 1000)::bigint from submission_version sv where sv.submission_id = "submission"."id")`.mapWith(
              (v) => (v === null || v === undefined ? null : new Date(Number(v))),
            ),
          })
          .from(submission)
          .where(inArray(submission.deliverableId, ids)),
      ])
    : [[], []]
  const active = people.filter((p) => p.active)
  return {
    tasks,
    deliverables: deliverables.map((d) => ({
      id: d.id,
      dueAt: d.dueAt,
      assignees: assigneesFor(
        d.assignMode,
        selected.filter((s) => s.deliverableId === d.id).map((s) => s.userId),
        active,
      ),
    })),
    submissions: subs.map((s) => ({ ...s, firstAt: s.firstAt as Date | null })),
    comments,
    taskCount: tasks.length,
    deliverableCount: deliverables.length,
  }
}

export type ContributionRow = {
  userId: string
  name: string
  role: MemberRole
  former: boolean
  c: Contribution
}

export type ProjectInsights = {
  rows: ContributionRow[]
  former: ContributionRow[]
  workload: WorkloadBar[]
  empty: boolean
}

/**
 * Contribution + workload for the viewer. Members get only their own row and bar: other members'
 * numbers never leave the server for them.
 */
export async function projectInsights(
  projectId: string,
  viewer: { id: string; seeAll: boolean },
  range: Range,
  now: Date,
): Promise<ProjectInsights> {
  const { rows, former, workload, empty } = await projectInsightsWithData(
    projectId,
    viewer,
    range,
    now,
  )
  return { rows, former, workload, empty }
}

/**
 * `projectInsights` plus the raw rows behind it (Home's weekly chart reuses them, so they load once).
 * Server only: `data` holds every person's rows; callers filter before anything reaches a component.
 */
export async function projectInsightsWithData(
  projectId: string,
  viewer: { id: string; seeAll: boolean },
  range: Range,
  now: Date,
): Promise<ProjectInsights & { data: InsightData }> {
  const people = await projectPeople(projectId, { full: viewer.seeAll })
  const [data, attendance] = await Promise.all([
    loadInsightData(projectId, people),
    loadAttendanceData(projectId),
  ])
  const from = rangeStart(range, now)
  const today = manilaToday(now)
  const rates = attendanceRates(attendance.meetings, attendance.memberships, attendance.rows, {
    from,
    to: now,
  })
  const toRow = (p: InsightPerson): ContributionRow => ({
    userId: p.userId,
    name: p.name,
    role: p.role,
    former: !p.active,
    c: { ...contribution(p.userId, data, { from, now, today }), meetings: rates.get(p.userId) },
  })
  const peers = people.filter((p) => p.active && p.role !== "adviser")
  const empty = isEmptyProject(data.taskCount, data.deliverableCount)
  if (!viewer.seeAll) {
    const me = peers.filter((p) => p.userId === viewer.id)
    return {
      rows: me.map(toRow),
      former: [],
      workload: workloadBars(
        me.map((p) => ({ id: p.userId, name: p.name })),
        data.tasks,
        { unassigned: false },
      ),
      empty,
      data,
    }
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)
  const rows = peers.map(toRow).sort(byName)
  const former = people
    .filter((p) => !p.active)
    .map(toRow)
    .filter((r) => hasWork(r.c))
    .sort(byName)
  return {
    rows,
    former,
    workload: workloadBars(
      rows.map((r) => ({ id: r.userId, name: r.name })),
      data.tasks,
      { unassigned: true },
    ),
    empty,
    data,
  }
}

/** All-time contribution for a set of teammates (rating page: shown while a round is open). */
export async function teammateNumbers(projectId: string, userIds: string[], now: Date) {
  const people = await projectPeople(projectId)
  const data = await loadInsightData(projectId, people)
  return new Map(userIds.map((id) => [id, contribution(id, data, { from: null, now })] as const))
}

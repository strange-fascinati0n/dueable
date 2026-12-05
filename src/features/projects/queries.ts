import { and, asc, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm"
import { DEMO_EMAIL_HIDDEN } from "@/features/demo/service"
import { manilaWeekRange } from "@/lib/format"
import { db } from "@/server/db"
import { fullNameLine } from "@/features/profile/service"
import { personName, personImage } from "@/server/db/person"
import { project, projectMember, task, user, type MemberRole } from "@/server/db/schema"
import { canSeeEmails } from "@/server/permissions"
import { inactiveInfo, progressPercent } from "./service"

export type ProjectCard = {
  id: string
  name: string
  role: MemberRole
  archived: boolean
  progress: number | null
  dueThisWeek: number
  people: { id: string; name: string; image: string | null }[]
}

/** Projects the user is an active member of, with card stats. */
export async function listMyProjects(userId: string): Promise<ProjectCard[]> {
  const rows = await db
    .select({
      id: project.id,
      name: project.name,
      archivedAt: project.archivedAt,
      role: projectMember.role,
      createdAt: project.createdAt,
    })
    .from(projectMember)
    .innerJoin(project, eq(project.id, projectMember.projectId))
    .where(and(eq(projectMember.userId, userId), isNull(projectMember.removedAt)))
    .orderBy(desc(project.createdAt))
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)
  const week = manilaWeekRange()

  const [taskStats, myDue, people] = await Promise.all([
    db
      .select({
        projectId: task.projectId,
        total: count(),
        done: sql<number>`count(*) filter (where ${task.status} = 'done')`.mapWith(Number),
        dueWeek:
          sql<number>`count(*) filter (where ${task.status} <> 'done' and ${task.dueDate} between ${week.startDay} and ${week.endDay})`.mapWith(
            Number,
          ),
      })
      .from(task)
      .where(and(inArray(task.projectId, ids), isNull(task.archivedAt)))
      .groupBy(task.projectId),
    db
      .select({ projectId: task.projectId, n: count() })
      .from(task)
      .where(
        and(
          inArray(task.projectId, ids),
          isNull(task.archivedAt),
          eq(task.assigneeId, userId),
          ne(task.status, "done"),
          sql`${task.dueDate} between ${week.startDay} and ${week.endDay}`,
        ),
      )
      .groupBy(task.projectId),
    db
      .select({
        projectId: projectMember.projectId,
        id: user.id,
        name: personName(user),
        image: personImage(user),
      })
      .from(projectMember)
      .innerJoin(user, eq(user.id, projectMember.userId))
      .where(and(inArray(projectMember.projectId, ids), isNull(projectMember.removedAt)))
      .orderBy(asc(projectMember.joinedAt)),
  ])

  return rows.map((r) => {
    const s = taskStats.find((t) => t.projectId === r.id)
    const mine = myDue.find((t) => t.projectId === r.id)?.n ?? 0
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      archived: Boolean(r.archivedAt),
      progress: progressPercent(s?.done ?? 0, s?.total ?? 0),
      dueThisWeek: r.role === "member" ? mine : (s?.dueWeek ?? 0),
      people: people
        .filter((p) => p.projectId === r.id)
        .map((p) => ({ id: p.id, name: p.name, image: p.image })),
    }
  })
}

export type SwitcherProject = { id: string; name: string; role: MemberRole }

/** Active (non-archived) projects for the switcher. */
export async function listSwitcherProjects(userId: string): Promise<SwitcherProject[]> {
  return db
    .select({ id: project.id, name: project.name, role: projectMember.role })
    .from(projectMember)
    .innerJoin(project, eq(project.id, projectMember.projectId))
    .where(
      and(
        eq(projectMember.userId, userId),
        isNull(projectMember.removedAt),
        isNull(project.archivedAt),
      ),
    )
    .orderBy(asc(project.name))
}

export type MemberRow = {
  userId: string
  name: string
  /** Google name under the nickname: Leaders/Advisers only, when it differs. */
  fullName: string | null
  image: string | null
  email: string | null
  role: MemberRole
  joinedAt: Date
  openTasks: number
  /** Manila day last active when inactive 60+ days; Leaders only (null for everyone else). */
  inactiveSince: string | null
}

/**
 * Active members. Emails only when the viewer is a Leader or Adviser; in the shared demo project the
 * personas' synthetic emails are replaced by "Hidden in the demo".
 */
export async function listMembers(
  projectId: string,
  viewerRole: MemberRole,
  opts: { hideEmails?: boolean } = {},
): Promise<MemberRow[]> {
  const showEmail = canSeeEmails(viewerRole)
  const now = new Date()
  const rows = await db
    .select({
      userId: user.id,
      name: personName(user),
      googleName: user.name,
      nickname: user.nickname,
      image: personImage(user),
      email: user.email,
      role: projectMember.role,
      joinedAt: projectMember.joinedAt,
      lastSeenAt: user.lastSeenAt,
      openTasks:
        sql<number>`(select count(*) from task t where t.project_id = ${projectId} and t.assignee_id = "user"."id" and t.status <> 'done' and t.archived_at is null)`.mapWith(
          Number,
        ),
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
    .orderBy(
      sql`case ${projectMember.role} when 'leader' then 0 when 'adviser' then 1 else 2 end`,
      asc(personName(user)),
    )
  return rows.map(({ googleName, nickname, lastSeenAt, ...r }) => ({
    ...r,
    fullName: fullNameLine({ name: googleName, nickname }, viewerRole),
    email: showEmail ? (opts.hideEmails ? DEMO_EMAIL_HIDDEN : r.email) : null,
    inactiveSince: inactiveDay(viewerRole, lastSeenAt, now),
  }))
}

export async function countActiveLeaders(projectId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.role, "leader"),
        isNull(projectMember.removedAt),
      ),
    )
  return r?.n ?? 0
}

/** Invite preview: name, first Leader's name, member count. */
export async function getInvitePreview(code: string) {
  const [p] = await db.select().from(project).where(eq(project.inviteCode, code))
  if (!p) return null
  const [members, [leader]] = await Promise.all([
    db
      .select({ n: count() })
      .from(projectMember)
      .where(and(eq(projectMember.projectId, p.id), isNull(projectMember.removedAt))),
    db
      .select({ name: personName(user) })
      .from(projectMember)
      .innerJoin(user, eq(user.id, projectMember.userId))
      .where(
        and(
          eq(projectMember.projectId, p.id),
          eq(projectMember.role, "leader"),
          isNull(projectMember.removedAt),
        ),
      )
      .orderBy(asc(projectMember.joinedAt))
      .limit(1),
  ])
  return { project: p, memberCount: members[0]?.n ?? 0, leaderName: leader?.name ?? null }
}

export async function isActiveMember(projectId: string, userId: string) {
  const [r] = await db
    .select({ id: projectMember.id })
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.userId, userId),
        isNull(projectMember.removedAt),
      ),
    )
  return Boolean(r)
}

/** Leaders see when someone has been inactive 60+ days; nobody else gets the date. */
function inactiveDay(viewerRole: MemberRole, lastSeenAt: Date | null, now: Date) {
  if (viewerRole !== "leader") return null
  const info = inactiveInfo(lastSeenAt, now)
  return info.inactive ? info.lastActiveDay : null
}

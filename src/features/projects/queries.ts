import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import { DEMO_EMAIL_HIDDEN } from "@/features/demo/service"
import {
  selectedAssignees,
  storedBytesByProject,
  submissionsFor,
} from "@/features/submissions/queries"
import { assigneesFor, counts, personStatus } from "@/features/submissions/service"
import { manilaDay } from "@/lib/format"
import { db } from "@/server/db"
import { fullNameLine } from "@/features/profile/service"
import { personName, personImage } from "@/server/db/person"
import {
  deliverable,
  project,
  projectMember,
  task,
  user,
  type MemberRole,
} from "@/server/db/schema"
import { canSeeEmails } from "@/server/permissions"
import {
  inactiveInfo,
  type ProjectSummary,
  type SummaryDeliverable,
  summarizeProject,
} from "./service"

export type ProjectRow = {
  id: string
  name: string
  school: string | null
  section: string | null
  role: MemberRole
  archived: boolean
  /** Sum of this project's stored upload versions (bytes). */
  storedBytes: number
} & ProjectSummary

/**
 * Projects the user is an active member of, with List/Overview numbers. 1 membership query, then 6
 * queries across all of them (tasks, members, deliverables, selected assignees, submissions,
 * storage), whatever the number of projects; risks and health are computed in memory.
 */
export async function listMyProjects(userId: string, now = new Date()): Promise<ProjectRow[]> {
  const rows = await db
    .select({
      id: project.id,
      name: project.name,
      school: project.school,
      section: project.section,
      archivedAt: project.archivedAt,
      role: projectMember.role,
    })
    .from(projectMember)
    .innerJoin(project, eq(project.id, projectMember.projectId))
    .where(and(eq(projectMember.userId, userId), isNull(projectMember.removedAt)))
    .orderBy(desc(project.createdAt))
  if (rows.length === 0) return []
  const ids = rows.map((r) => r.id)

  const [tasks, members, deliverables, bytes] = await Promise.all([
    db
      .select({
        projectId: task.projectId,
        id: task.id,
        number: task.number,
        title: task.title,
        status: task.status,
        dueDate: task.dueDate,
        assigneeId: task.assigneeId,
        completedAt: task.completedAt,
        createdAt: task.createdAt,
      })
      .from(task)
      .where(and(inArray(task.projectId, ids), isNull(task.archivedAt))),
    db
      .select({
        projectId: projectMember.projectId,
        userId: projectMember.userId,
        role: projectMember.role,
      })
      .from(projectMember)
      .where(and(inArray(projectMember.projectId, ids), isNull(projectMember.removedAt))),
    db
      .select({
        id: deliverable.id,
        projectId: deliverable.projectId,
        title: deliverable.title,
        dueAt: deliverable.dueAt,
        assignMode: deliverable.assignMode,
      })
      .from(deliverable)
      .where(and(inArray(deliverable.projectId, ids), isNull(deliverable.archivedAt))),
    storedBytesByProject(ids),
  ])
  const deliverableIds = deliverables.map((d) => d.id)
  const [selected, subs] = await Promise.all([
    selectedAssignees(deliverableIds),
    submissionsFor(deliverableIds),
  ])

  return rows.map((r) => {
    const people = members.filter((m) => m.projectId === r.id)
    const summaryDeliverables: SummaryDeliverable[] = deliverables
      .filter((d) => d.projectId === r.id)
      .map((d) => {
        const assignees = assigneesFor(
          d.assignMode,
          selected.filter((s) => s.deliverableId === d.id).map((s) => s.userId),
          people,
        )
        const dSubs = subs.filter((s) => s.deliverableId === d.id)
        const c = counts(
          assignees.map((uid) =>
            personStatus(dSubs.find((s) => s.submitterId === uid) ?? null, d.dueAt, now),
          ),
        )
        return {
          id: d.id,
          title: d.title,
          dueDay: manilaDay(d.dueAt),
          submitted: c.submitted,
          total: c.total,
          assignees,
        }
      })
    const archived = Boolean(r.archivedAt)
    return {
      id: r.id,
      name: r.name,
      school: r.school,
      section: r.section,
      role: r.role,
      archived,
      storedBytes: bytes.get(r.id) ?? 0,
      ...summarizeProject({
        archived,
        tasks: tasks.filter((t) => t.projectId === r.id),
        deliverables: summaryDeliverables,
        people,
        viewer: { id: userId, role: r.role },
        now,
      }),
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

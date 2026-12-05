import { and, desc, eq, gt, isNull, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { project, projectMember, session } from "@/server/db/schema"
import { type MembershipRow, soleLeaderBlocks } from "./service"

type Q = Pick<typeof db, "select">

/** The person's active memberships with Leader/member counts (input to the sole-Leader rule). */
export async function getMembershipRows(userId: string, q: Q = db): Promise<MembershipRow[]> {
  return q
    .select({
      projectId: project.id,
      projectName: project.name,
      archived: sql<boolean>`${project.archivedAt} is not null`,
      myRole: projectMember.role,
      activeLeaders:
        sql<number>`(select count(*) from project_member pm where pm.project_id = "project"."id" and pm.role = 'leader' and pm.removed_at is null)`.mapWith(
          Number,
        ),
      activeMembers:
        sql<number>`(select count(*) from project_member pm where pm.project_id = "project"."id" and pm.removed_at is null)`.mapWith(
          Number,
        ),
    })
    .from(projectMember)
    .innerJoin(project, eq(project.id, projectMember.projectId))
    .where(and(eq(projectMember.userId, userId), isNull(projectMember.removedAt)))
    .orderBy(project.name)
}

export async function getSoleLeaderBlocks(userId: string) {
  return soleLeaderBlocks(await getMembershipRows(userId))
}

/** My unexpired sessions: this device first, then most recently active. No tokens, no IPs. */
export async function listMySessions(userId: string, currentId: string, now: Date = new Date()) {
  const rows = await db
    .select({
      id: session.id,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.updatedAt))
  const current = rows.filter((r) => r.id === currentId)
  return [...current, ...rows.filter((r) => r.id !== currentId)].map((r) => ({
    ...r,
    current: r.id === currentId,
  }))
}

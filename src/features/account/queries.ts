import { and, eq, isNull, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { project, projectMember } from "@/server/db/schema"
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

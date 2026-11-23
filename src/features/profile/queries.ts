import { and, eq, isNull, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { projectMember, user } from "@/server/db/schema"

/** Do these two people both actively belong to at least one project (archived projects count)? */
export async function sharesActiveProject(viewerId: string, targetId: string): Promise<boolean> {
  const theirs = alias(projectMember, "theirs")
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(projectMember)
    .innerJoin(
      theirs,
      and(
        eq(theirs.projectId, projectMember.projectId),
        eq(theirs.userId, targetId),
        isNull(theirs.removedAt),
      ),
    )
    .where(and(eq(projectMember.userId, viewerId), isNull(projectMember.removedAt)))
    .limit(1)
  return Boolean(row)
}

/** Avatar fields of one person (for the avatar route). */
export async function getAvatarTarget(userId: string) {
  const [row] = await db
    .select({
      deletedAt: user.deletedAt,
      avatarSource: user.avatarSource,
      avatarKey: user.avatarKey,
    })
    .from(user)
    .where(eq(user.id, userId))
  return row ?? null
}

/** Is this avatar key already someone's photo? (A finalize can't claim another person's upload.) */
export async function avatarKeyInUse(key: string): Promise<boolean> {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.avatarKey, key)).limit(1)
  return Boolean(row)
}

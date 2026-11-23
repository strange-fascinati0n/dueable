import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { projectMember, user } from "@/server/db/schema"

export async function listUsers() {
  return (
    db
      .select({
        id: user.id,
        name: user.name,
        nickname: user.nickname,
        email: user.email,
        createdAt: user.createdAt,
        banned: user.banned,
        role: user.role,
        projects: sql<number>`count(${projectMember.id})`.mapWith(Number),
      })
      .from(user)
      .leftJoin(
        projectMember,
        sql`${projectMember.userId} = ${user.id} and ${isNull(projectMember.removedAt)}`,
      )
      // Deleted accounts and the demo account/personas are not real users to manage.
      .where(and(isNull(user.deletedAt), eq(user.isDemo, false)))
      .groupBy(user.id)
      .orderBy(asc(user.name))
  )
}

export async function getUserName(id: string) {
  const [u] = await db.select({ name: user.name }).from(user).where(eq(user.id, id))
  return u?.name ?? null
}

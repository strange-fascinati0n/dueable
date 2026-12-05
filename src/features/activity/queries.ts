import { and, desc, eq, inArray, lt, or } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { personImage, personName } from "@/server/db/person"
import { activity, user } from "@/server/db/schema"
import { LOG_PAGE_SIZE, LOG_TYPES } from "./service"

const actor = alias(user, "actor")
const subject = alias(user, "subject")

export type LogCursor = { createdAt: Date; id: string }

/** Team › Activity log: membership, archive and invite changes, newest first, 50 per page. */
export async function listActivityLog(projectId: string, before?: LogCursor) {
  const rows = await db
    .select({
      id: activity.id,
      type: activity.type,
      actorName: personName(actor),
      actorImage: personImage(actor),
      subjectName: personName(subject),
      payload: activity.payload,
      createdAt: activity.createdAt,
    })
    .from(activity)
    .innerJoin(actor, eq(actor.id, activity.actorId))
    .leftJoin(subject, eq(subject.id, activity.subjectUserId))
    .where(
      and(
        eq(activity.projectId, projectId),
        inArray(activity.type, [...LOG_TYPES]),
        before
          ? or(
              lt(activity.createdAt, before.createdAt),
              and(eq(activity.createdAt, before.createdAt), lt(activity.id, before.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(activity.createdAt), desc(activity.id))
    .limit(LOG_PAGE_SIZE + 1)
  return { rows: rows.slice(0, LOG_PAGE_SIZE), more: rows.length > LOG_PAGE_SIZE }
}

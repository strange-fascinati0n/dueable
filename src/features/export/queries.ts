import { and, count, eq, gte, isNull } from "drizzle-orm"
import { db } from "@/server/db"
import { type ExportChoice, exportLog } from "@/server/db/schema"
import { EXPORT_WINDOW_MS } from "./service"

/** Downloads (exports + my data) this person started on this Manila day. */
export async function exportsToday(userId: string, day: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(exportLog)
    .where(and(eq(exportLog.userId, userId), eq(exportLog.day, day)))
  return row?.n ?? 0
}

export async function logExport(input: {
  userId: string
  projectId: string | null
  choice: ExportChoice
  day: string
}): Promise<void> {
  await db.insert(exportLog).values(input)
}

/**
 * Was a download started by this person (for this project, or "my data" when null) in the last
 * 2 hours? Data pages and file links are only handed out then.
 */
export async function exportStarted(
  userId: string,
  projectId: string | null,
  now: Date,
): Promise<boolean> {
  const [row] = await db
    .select({ id: exportLog.id })
    .from(exportLog)
    .where(
      and(
        eq(exportLog.userId, userId),
        projectId ? eq(exportLog.projectId, projectId) : isNull(exportLog.projectId),
        gte(exportLog.createdAt, new Date(now.getTime() - EXPORT_WINDOW_MS)),
      ),
    )
    .limit(1)
  return Boolean(row)
}

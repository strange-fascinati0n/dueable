import { and, eq, isNull } from "drizzle-orm"
import { db } from "@/server/db"
import { account, project, projectMember } from "@/server/db/schema"
import {
  type GoogleFormOption,
  googleFormOption as formOption,
  isCalendarConnected,
} from "./service"

/** The user's Google account row (never returns tokens; only whether one is stored). */
export async function googleAccount(userId: string) {
  const [row] = await db
    .select({ id: account.id, scope: account.scope, refreshToken: account.refreshToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "google")))
    .limit(1)
  if (!row) return null
  return { id: row.id, scope: row.scope, hasRefreshToken: Boolean(row.refreshToken) }
}

export async function isConnected(userId: string): Promise<boolean> {
  const acc = await googleAccount(userId)
  return isCalendarConnected(
    acc && { scope: acc.scope, refreshToken: acc.hasRefreshToken ? "x" : null },
  )
}

/** Google line for the schedule/edit form. */
export async function googleFormOption(
  user: { id: string; isDemo?: boolean | null },
  meeting: { googleOwnerId: string | null; googleOwnerName: string | null } | null,
): Promise<GoogleFormOption> {
  const needsConnection = !meeting || meeting.googleOwnerId === user.id
  const connected = needsConnection && !user.isDemo ? await isConnected(user.id) : false
  return formOption({ userId: user.id, isDemo: Boolean(user.isDemo), connected, meeting })
}

/** Account section shows to people who lead at least one active project (or are connected). */
export async function leadsActiveProject(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: projectMember.id })
    .from(projectMember)
    .innerJoin(project, eq(project.id, projectMember.projectId))
    .where(
      and(
        eq(projectMember.userId, userId),
        eq(projectMember.role, "leader"),
        isNull(projectMember.removedAt),
        isNull(project.archivedAt),
      ),
    )
    .limit(1)
  return Boolean(row)
}

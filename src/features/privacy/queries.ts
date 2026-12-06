import { and, eq, inArray, isNull } from "drizzle-orm"
import { db } from "@/server/db"
import { projectMember, userPreference } from "@/server/db/schema"
import { cleanMuted, DEFAULT_PREFS, type Prefs } from "./service"

/** This person's settings (defaults when they never changed one). */
export async function getPrefs(userId: string): Promise<Prefs> {
  const [row] = await db
    .select({
      hidePhoto: userPreference.hidePhoto,
      aiOptOut: userPreference.aiOptOut,
      mutedKinds: userPreference.mutedKinds,
    })
    .from(userPreference)
    .where(eq(userPreference.userId, userId))
  if (!row) return DEFAULT_PREFS
  return {
    hidePhoto: row.hidePhoto,
    aiOptOut: row.aiOptOut,
    mutedKinds: cleanMuted(row.mutedKinds),
  }
}

export async function savePrefs(userId: string, prefs: Prefs): Promise<void> {
  await db
    .insert(userPreference)
    .values({ userId, ...prefs })
    .onConflictDoUpdate({
      target: userPreference.userId,
      set: { hidePhoto: prefs.hidePhoto, aiOptOut: prefs.aiOptOut, mutedKinds: prefs.mutedKinds },
    })
}

/** Muted bell groups per recipient (only people who muted something are listed). */
export async function mutedFor(userIds: readonly string[]): Promise<Map<string, string[]>> {
  const ids = [...new Set(userIds)]
  if (!ids.length) return new Map()
  const rows = await db
    .select({ userId: userPreference.userId, mutedKinds: userPreference.mutedKinds })
    .from(userPreference)
    .where(inArray(userPreference.userId, ids))
  return new Map(rows.filter((r) => r.mutedKinds.length).map((r) => [r.userId, r.mutedKinds]))
}

/** Active members of the project who keep their tasks out of the AI. */
export async function optedOutIn(projectId: string): Promise<Set<string>> {
  const rows = await db
    .select({ userId: projectMember.userId })
    .from(projectMember)
    .innerJoin(userPreference, eq(userPreference.userId, projectMember.userId))
    .where(
      and(
        eq(projectMember.projectId, projectId),
        isNull(projectMember.removedAt),
        eq(userPreference.aiOptOut, true),
      ),
    )
  return new Set(rows.map((r) => r.userId))
}

/** Does this person hide their photo from others? */
export async function hidesPhoto(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ hidePhoto: userPreference.hidePhoto })
    .from(userPreference)
    .where(eq(userPreference.userId, userId))
  return Boolean(row?.hidePhoto)
}

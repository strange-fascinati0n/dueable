// Pure rules for account deletion. No database or network here.
import { z } from "zod"
import type { MemberRole } from "@/server/db/schema"

export const DELETED_NAME = "Deleted user"
export const DELETE_CONFIRM = "DELETE"
export const SOLE_LEADER_ERROR =
  "You're the only Leader of a project. Make someone else Leader or archive it first."
export const ACCOUNT_DELETED = "Your account was deleted."

/** Server-side check of the typed confirmation (exact, case-sensitive). */
export const deleteInput = z.object({
  confirm: z.literal(DELETE_CONFIRM, { error: "Type DELETE to confirm." }),
})

export function isDeleteConfirmed(text: string): boolean {
  return text === DELETE_CONFIRM
}

/** A deleted person's display name (names are rendered live from `user`, so this shows everywhere). */
export function isDeletedName(name: string | null | undefined): boolean {
  return name === DELETED_NAME
}

export type MembershipRow = {
  projectId: string
  projectName: string
  archived: boolean
  myRole: MemberRole
  activeLeaders: number
  activeMembers: number
}

export type SoleLeaderBlock = {
  projectId: string
  projectName: string
  /** "archive" when they're the only member left (nobody to promote). */
  fix: "members" | "archive"
}

/** Active projects where this person is the only active Leader. Archived projects don't count. */
export function soleLeaderBlocks(rows: MembershipRow[]): SoleLeaderBlock[] {
  return rows
    .filter((r) => !r.archived && r.myRole === "leader" && r.activeLeaders <= 1)
    .map((r) => ({
      projectId: r.projectId,
      projectName: r.projectName,
      fix: r.activeMembers <= 1 ? "archive" : "members",
    }))
}

/** Fields written on deletion: personal data erased, consent kept as a record. */
export function anonymizedUser(userId: string, now: Date) {
  return {
    name: DELETED_NAME,
    email: `deleted-${userId}@deleted.invalid`,
    emailVerified: false,
    image: null,
    nickname: null,
    avatarKey: null,
    avatarSource: "none" as const,
    lastProjectId: null,
    deletedAt: now,
  }
}

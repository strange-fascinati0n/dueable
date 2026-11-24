"use server"

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm"
import { recordActivity } from "@/features/activity/record"
import { revokeGoogle } from "@/features/google-calendar/client"
import { isConnected } from "@/features/google-calendar/queries"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertNotDemo, requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import {
  account,
  assistantUsage,
  projectMember,
  riskBrief,
  riskDismissal,
  session,
  task,
  user,
  verification,
} from "@/server/db/schema"
import { getMembershipRows } from "./queries"
import { anonymizedUser, deleteInput, SOLE_LEADER_ERROR, soleLeaderBlocks } from "./service"

/**
 * Delete my account: erase name/email/photo and sign-in, end memberships, keep group work
 * (comments, submissions, files, reviews, done tasks) shown as "Deleted user". Open tasks are unassigned.
 * Sole Leader of an active project → refused (checked again inside the transaction).
 */
export async function deleteMyAccount(input: { confirm: string }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireActionUser({ allowUnconsented: true })
    assertNotDemo(me, "account.delete")
    const parsed = deleteInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Type DELETE to confirm.")
    const oldEmail = me.email
    const now = new Date()
    // Optional Google Calendar grant: revoke at Google first (best effort; tokens go with the
    // account rows below). Only once we know the deletion isn't blocked.
    if (!soleLeaderBlocks(await getMembershipRows(me.id)).length && (await isConnected(me.id))) {
      await revokeGoogle(me.id)
    }

    await db.transaction(async (tx) => {
      const rows = await getMembershipRows(me.id, tx)
      if (soleLeaderBlocks(rows).length) throw new ActionError(SOLE_LEADER_ERROR)
      const projectIds = rows.map((r) => r.projectId)

      await tx.update(user).set(anonymizedUser(me.id, now)).where(eq(user.id, me.id))
      await tx.delete(session).where(eq(session.userId, me.id))
      await tx.delete(account).where(eq(account.userId, me.id))
      await tx.delete(verification).where(eq(verification.identifier, oldEmail))
      // Ask Dueable keeps only daily counts (no questions or answers); remove them too.
      await tx.delete(assistantUsage).where(eq(assistantUsage.userId, me.id))
      // Co-pilot: dismissals and any stored delay-risk brief naming this person are cleared
      // (the brief is rebuilt from live data on the next visit, showing "Deleted user").
      await tx.delete(riskDismissal).where(eq(riskDismissal.userId, me.id))
      if (projectIds.length) {
        await tx
          .delete(riskBrief)
          .where(
            and(
              inArray(riskBrief.projectId, projectIds),
              sql`${riskBrief.data}::text like ${`%${me.id}%`}`,
            ),
          )
      }
      if (projectIds.length) {
        await tx
          .update(projectMember)
          .set({ removedAt: now })
          .where(and(eq(projectMember.userId, me.id), isNull(projectMember.removedAt)))
        // Same as leaving: open tasks go back to unassigned; done work stays credited.
        await tx
          .update(task)
          .set({ assigneeId: null })
          .where(
            and(
              inArray(task.projectId, projectIds),
              eq(task.assigneeId, me.id),
              ne(task.status, "done"),
            ),
          )
        for (const projectId of projectIds) {
          await recordActivity({ projectId, actorId: me.id, type: "member_left" }, tx)
        }
      }
    })
    // Sessions are gone; the client then opens /api/session/end?reason=deleted to clear the cookie.
    console.info("[account] deleted", me.id)
  })
}

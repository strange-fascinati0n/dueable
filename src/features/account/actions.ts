"use server"

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm"
import { cookies } from "next/headers"
import { z } from "zod"
import { recordActivity } from "@/features/activity/record"
import { revokeGoogle } from "@/features/google-calendar/client"
import { isConnected } from "@/features/google-calendar/queries"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import {
  assertFreshSignIn,
  assertNotDemo,
  assertWritable,
  currentSession,
  requireActionUser,
} from "@/server/authz"
import { db } from "@/server/db"
import {
  account,
  assistantMessage,
  exportLog,
  userPreference,
  assistantUsage,
  knownDevice,
  notification,
  projectMember,
  riskBrief,
  riskDismissal,
  session,
  task,
  user,
  verification,
} from "@/server/db/schema"
import { getMembershipRows } from "./queries"
import {
  anonymizedUser,
  deleteInput,
  deviceLabel,
  isFreshSignIn,
  SOLE_LEADER_ERROR,
  signedOutOneToast,
  signedOutOthersToast,
  soleLeaderBlocks,
} from "./service"

/**
 * Delete my account: erase name/email/photo and sign-in, end memberships, keep group work
 * (comments, submissions, files, reviews, done tasks) shown as "Deleted user". Open tasks are unassigned.
 * Sole Leader of an active project → refused (checked again inside the transaction).
 */
export async function deleteMyAccount(input: { confirm: string }): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireActionUser({ allowUnconsented: true })
    assertNotDemo(me, "account.delete")
    assertWritable()
    const parsed = deleteInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Type DELETE to confirm.")
    await assertFreshSignIn(me)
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
      await tx.delete(knownDevice).where(eq(knownDevice.userId, me.id))
      // Account-level bell items (new sign-ins); project items stay with the project's history.
      await tx
        .delete(notification)
        .where(and(eq(notification.userId, me.id), isNull(notification.projectId)))
      await tx.delete(account).where(eq(account.userId, me.id))
      await tx.delete(verification).where(eq(verification.identifier, oldEmail))
      // Ask Dueable: daily counts and the saved history in every project.
      await tx.delete(assistantUsage).where(eq(assistantUsage.userId, me.id))
      await tx.delete(assistantMessage).where(eq(assistantMessage.userId, me.id))
      // Privacy settings and the download counter (the Activity log keeps "exported the project").
      await tx.delete(userPreference).where(eq(userPreference.userId, me.id))
      await tx.delete(exportLog).where(eq(exportLog.userId, me.id))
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

// --- Where you're signed in ---------------------------------------------------------------------

const RECONFIRM_COOKIE = "dueable_reconfirm"
const sessionIdInput = z.object({ sessionId: z.uuid() })
const NOT_FOUND = "That device is already signed out."

async function requireDevicesUser() {
  const me = await requireActionUser()
  assertNotDemo(me, "account.devices")
  const current = await currentSession()
  if (!current) throw new ActionError("Please sign in again.", "/sign-in")
  return { me, current }
}

/** Sign out one of my other devices. Never this device (the profile menu does that). */
export async function revokeMySession(input: { sessionId: string }): Promise<ActionResult<string>> {
  return runAction(async () => {
    const parsed = sessionIdInput.safeParse(input)
    if (!parsed.success) throw new ActionError(NOT_FOUND)
    const { me, current } = await requireDevicesUser()
    if (parsed.data.sessionId === current.id) throw new ActionError(NOT_FOUND)
    const [gone] = await db
      .delete(session)
      .where(and(eq(session.id, parsed.data.sessionId), eq(session.userId, me.id)))
      .returning({ userAgent: session.userAgent })
    if (!gone) throw new ActionError(NOT_FOUND)
    console.info("[account] signed out a device", me.id)
    return signedOutOneToast(deviceLabel(gone.userAgent))
  })
}

/** Sign out every device but this one. */
export async function revokeOtherSessions(): Promise<ActionResult<string>> {
  return runAction(async () => {
    const { me, current } = await requireDevicesUser()
    const gone = await db
      .delete(session)
      .where(and(eq(session.userId, me.id), ne(session.id, current.id)))
      .returning({ id: session.id })
    console.info("[account] signed out other devices", me.id, gone.length)
    return signedOutOthersToast(gone.length)
  })
}

/** Is the sign-in fresh enough for a risky action? (Delete checks before showing the DELETE box.) */
export async function checkFreshSignIn(): Promise<ActionResult<{ fresh: boolean }>> {
  return runAction(async () => {
    const me = await requireActionUser({ allowUnconsented: true })
    if (me.isDemo) return { fresh: true }
    const current = await currentSession()
    return { fresh: Boolean(current && isFreshSignIn(current.createdAt, new Date())) }
  })
}

/**
 * Before "Continue with Google": remember this device's current session (httpOnly, 15 minutes) so
 * the session the new sign-in replaces can be removed when the person comes back.
 */
export async function beginReconfirm(): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireActionUser({ allowUnconsented: true })
    assertNotDemo(me, "account.devices")
    const current = await currentSession()
    if (!current) throw new ActionError("Please sign in again.", "/sign-in")
    ;(await cookies()).set(RECONFIRM_COOKIE, current.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 15 * 60,
    })
  })
}

/** Back from re-confirm: remove the replaced session of this same person, report freshness. */
export async function finishReconfirm(): Promise<ActionResult<{ fresh: boolean }>> {
  return runAction(async () => {
    const me = await requireActionUser({ allowUnconsented: true })
    const current = await currentSession()
    const jar = await cookies()
    const oldId = jar.get(RECONFIRM_COOKIE)?.value
    if (oldId) {
      jar.set(RECONFIRM_COOKIE, "", { path: "/", expires: new Date(0) })
      if (current && z.uuid().safeParse(oldId).success && oldId !== current.id) {
        await db.delete(session).where(and(eq(session.id, oldId), eq(session.userId, me.id)))
      }
    }
    return { fresh: Boolean(current && isFreshSignIn(current.createdAt, new Date())) }
  })
}

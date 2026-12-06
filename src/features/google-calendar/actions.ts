"use server"

import { and, eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertNotDemo, assertWritable, requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import { account, meeting } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { revokeGoogle } from "./client"
import { googleAccount, isConnected } from "./queries"
import { MEET_RETRY_FAILED, scopeWithoutCalendar } from "./service"
import { retryGoogleLink } from "./sync"

const meetingRef = z.object({ projectId: z.uuid(), meetingId: z.uuid() })

/** Owner's "Create Meet link" retry on the meeting page. */
export async function retryMeetLink(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const r = meetingRef.safeParse(input)
    if (!r.success) throw new ActionError("Please try again.")
    const ctx = await requireProjectAction(r.data.projectId, "meeting.manage")
    const [m] = await db
      .select()
      .from(meeting)
      .where(and(eq(meeting.id, r.data.meetingId), eq(meeting.projectId, r.data.projectId)))
    if (!m || m.archivedAt || m.cancelledAt)
      throw new ActionError("That meeting isn't available anymore.")
    if (m.googleOwnerId && m.googleOwnerId !== ctx.user.id) {
      throw new ActionError("You don't have permission to do that.")
    }
    if (!(await isConnected(ctx.user.id)) || !(await retryGoogleLink(m, ctx.user.id))) {
      throw new ActionError(MEET_RETRY_FAILED)
    }
    revalidatePath(`/p/${r.data.projectId}`, "layout")
  })
}

/**
 * Disconnect: revoke the grant at Google (best effort), then clear the stored tokens and the
 * calendar scope. The Google account row stays, so Google sign-in keeps working.
 */
export async function disconnectGoogleCalendar(): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireActionUser()
    assertNotDemo(me, "google.connect")
    assertWritable()
    const acc = await googleAccount(me.id)
    if (!acc) return
    await revokeGoogle(me.id)
    await db
      .update(account)
      .set({
        accessToken: null,
        refreshToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        scope: scopeWithoutCalendar(acc.scope),
      })
      .where(eq(account.id, acc.id))
    revalidatePath("/account")
  })
}

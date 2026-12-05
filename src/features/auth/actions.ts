"use server"

import { eq } from "drizzle-orm"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { env } from "@/env"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { isSafeReturnPath } from "@/features/account/service"
import { auth } from "@/server/auth"
import { requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import { user } from "@/server/db/schema"

const consentInput = z.object({ agreed: z.literal(true) })

export async function acceptConsent(input: { agreed: boolean }): Promise<ActionResult> {
  const result = await runAction(async () => {
    const parsed = consentInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Please tick the box to continue.")
    const me = await requireActionUser({ allowUnconsented: true })
    if (!me.consentedAt) {
      await db.update(user).set({ consentedAt: new Date() }).where(eq(user.id, me.id))
    }
  })
  if (result.ok) redirect("/")
  return result
}

const SEED_KEYS = ["ADMIN", "STAFF", "MEMBER2", "ADVISER", "NEW"] as const

/**
 * Dev-only quick sign-in as a seeded test user. The password never leaves the server.
 * Refused unless DEV_PASSWORD_LOGIN is on (which env validation forbids on Vercel).
 */
export async function devSignInAs(key: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    if (!env.DEV_PASSWORD_LOGIN || process.env.VERCEL) throw new ActionError("Not available.")
    const k = SEED_KEYS.find((s) => s === key)
    const email = k ? process.env[`SEED_${k}_EMAIL`] : undefined
    const password = k ? process.env[`SEED_${k}_PASSWORD`] : undefined
    if (!email || !password) throw new ActionError("Run pnpm db:seed first.")
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() })
  })
  if (result.ok) redirect("/")
  return result
}

/**
 * Dev-only "Confirm it's you": sign the current seeded user in again (new session, as Google would)
 * and come back to `returnTo`. Same guards as devSignInAs; the password never leaves the server.
 */
export async function devReconfirm(returnTo: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    if (!env.DEV_PASSWORD_LOGIN || process.env.VERCEL) throw new ActionError("Not available.")
    if (!isSafeReturnPath(returnTo)) throw new ActionError("Not available.")
    const me = await requireActionUser({ allowUnconsented: true })
    const k = SEED_KEYS.find((s) => process.env[`SEED_${s}_EMAIL`] === me.email)
    const password = k ? process.env[`SEED_${k}_PASSWORD`] : undefined
    if (!k || !password) throw new ActionError("Only seeded test users can do this locally.")
    await auth.api.signInEmail({ body: { email: me.email, password }, headers: await headers() })
  })
  if (result.ok) redirect(returnTo)
  return result
}

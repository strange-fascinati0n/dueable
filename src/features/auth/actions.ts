"use server"

import { eq } from "drizzle-orm"
import { redirect } from "next/navigation"
import { z } from "zod"
import { type ActionResult, ActionError, runAction } from "@/server/action"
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
    const { env } = await import("@/env")
    if (!env.DEV_PASSWORD_LOGIN || process.env.VERCEL) throw new ActionError("Not available.")
    const k = SEED_KEYS.find((s) => s === key)
    const email = k ? process.env[`SEED_${k}_EMAIL`] : undefined
    const password = k ? process.env[`SEED_${k}_PASSWORD`] : undefined
    if (!email || !password) throw new ActionError("Run pnpm db:seed first.")
    const { auth } = await import("@/server/auth")
    const { headers } = await import("next/headers")
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() })
  })
  if (result.ok) redirect("/")
  return result
}

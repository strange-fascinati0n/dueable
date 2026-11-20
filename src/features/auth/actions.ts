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

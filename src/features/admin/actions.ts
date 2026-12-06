"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { auth } from "@/server/auth"
import { assertNotDemo, assertWritable, requireActionUser } from "@/server/authz"
import { canGlobal } from "@/server/permissions"

const input = z.object({ userId: z.uuid(), on: z.boolean() })

/** Turn an account off (ban: signs them out, blocks sign-in) or back on. Global admins only. */
export async function setAccountEnabled(raw: {
  userId: string
  on: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const me = await requireActionUser()
    assertNotDemo(me, "admin")
    assertWritable()
    if (!canGlobal(me.role, "admin.users"))
      throw new ActionError("You don't have permission to do that.")
    const parsed = input.safeParse(raw)
    if (!parsed.success) throw new ActionError("Please try again.")
    if (parsed.data.userId === me.id) throw new ActionError("You can't turn off your own account.")
    const h = await headers()
    if (parsed.data.on) {
      await auth.api.unbanUser({ body: { userId: parsed.data.userId }, headers: h })
    } else {
      await auth.api.banUser({ body: { userId: parsed.data.userId }, headers: h })
    }
    revalidatePath("/admin/users")
  })
}

"use server"

import { eq } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { recordActivity } from "@/features/activity/record"
import { manilaDay } from "@/lib/format"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { deliverable } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { moveDueAtToDay } from "./service"

const GONE = "This deliverable isn't available anymore."

const moveDeadlineInput = z.object({
  deliverableId: z.uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
})

/**
 * Move a deadline to another Manila day, keeping its Manila time of day (computed here, never
 * from the client). Leaders only (`deliverable.edit`); refused on archived projects.
 */
export async function moveDeliverableDeadline(
  input: z.input<typeof moveDeadlineInput>,
): Promise<ActionResult<{ day: string }>> {
  return runAction(async () => {
    const r = moveDeadlineInput.safeParse(input)
    if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
    const data = r.data
    const [d] = await db.select().from(deliverable).where(eq(deliverable.id, data.deliverableId))
    if (!d || d.archivedAt) throw new ActionError(GONE)
    const ctx = await requireProjectAction(d.projectId, "deliverable.edit")
    const from = manilaDay(d.dueAt)
    if (from === data.day) return { day: from }
    const dueAt = moveDueAtToDay(d.dueAt, data.day)
    if (manilaDay(dueAt) !== data.day) throw new ActionError("Pick a date.")
    await db.transaction(async (tx) => {
      await tx.update(deliverable).set({ dueAt }).where(eq(deliverable.id, d.id))
      await recordActivity(
        {
          projectId: d.projectId,
          actorId: ctx.user.id,
          type: "deadline_moved",
          deliverableId: d.id,
          payload: { title: d.title, from, to: data.day },
        },
        tx,
      )
    })
    revalidatePath(`/p/${d.projectId}`, "layout")
    revalidatePath("/projects")
    return { day: data.day }
  })
}

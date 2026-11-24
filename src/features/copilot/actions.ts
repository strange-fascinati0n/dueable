"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { usageDays } from "@/features/assistant/service"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { requireProjectAction } from "@/server/project-access"
import { refreshesLeft } from "./budget"
import { generateBrief } from "./brief"
import { addDismissal, loadBrief, usageFor } from "./queries"

const projectInput = z.object({ projectId: z.uuid() })
const dismissInput = z.object({
  projectId: z.uuid(),
  key: z.string().regex(/^(task|deliverable):[0-9a-f-]{36}$/),
})

/**
 * First Leader/Adviser visit of the day: generate today's brief once (later calls are no-ops).
 * Archived projects never call the model.
 */
export async function ensureRiskBrief(input: {
  projectId: string
}): Promise<ActionResult<{ changed: boolean }>> {
  return runAction(async () => {
    const { projectId } = projectInput.parse(input)
    const ctx = await requireProjectAction(projectId, "copilot.risks.view")
    if (ctx.project.archivedAt) return { changed: false }
    const day = usageDays(new Date()).manila
    if (await loadBrief(projectId, day)) return { changed: false }
    return { changed: await generateBrief(ctx, false) }
  })
}

/** Leader's manual Refresh (3 a day; demo 1). */
export async function refreshRiskBrief(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = projectInput.parse(input)
    const ctx = await requireProjectAction(projectId, "copilot.risks.act")
    const days = usageDays(new Date())
    const { used } = await usageFor(projectId, "risk", days)
    if (refreshesLeft(Boolean(ctx.project.isDemo), used) <= 0) {
      throw new ActionError("No refreshes left today. The list updates again tomorrow.")
    }
    await generateBrief(ctx, true)
    revalidatePath(`/p/${projectId}`, "layout")
  })
}

/** "Dismiss for today" (per person; nothing about the task changes). */
export async function dismissRisk(input: {
  projectId: string
  key: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = dismissInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Please try again.")
    const ctx = await requireProjectAction(parsed.data.projectId, "copilot.risks.act")
    await addDismissal(ctx.project.id, ctx.user.id, usageDays(new Date()).manila, parsed.data.key)
    revalidatePath(`/p/${ctx.project.id}`, "layout")
  })
}

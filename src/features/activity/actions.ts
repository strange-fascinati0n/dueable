"use server"

import { z } from "zod"
import { type ActionResult, runAction } from "@/server/action"
import { requireProjectAction } from "@/server/project-access"
import { listActivityLog } from "./queries"
import { type LogItem, toLogItem } from "./service"

const loadInput = z.object({
  projectId: z.uuid(),
  before: z.object({ createdAt: z.iso.datetime(), id: z.uuid() }),
})

/** Leaders only (also on archived projects). */
export async function loadActivityLog(input: {
  projectId: string
  before: { createdAt: string; id: string }
}): Promise<ActionResult<{ items: LogItem[]; more: boolean }>> {
  return runAction(async () => {
    const data = loadInput.parse(input)
    await requireProjectAction(data.projectId, "project.activityLog", { allowArchived: true })
    const page = await listActivityLog(data.projectId, {
      createdAt: new Date(data.before.createdAt),
      id: data.before.id,
    })
    return { items: page.rows.map(toLogItem), more: page.more }
  })
}

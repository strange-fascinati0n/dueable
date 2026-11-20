"use server"

import { z } from "zod"
import { searchDeliverables } from "@/features/submissions/queries"
import { searchTasks } from "@/features/tasks/queries"
import { type ActionResult, runAction } from "@/server/action"
import { requireProjectAction } from "@/server/project-access"

const input = z.object({ projectId: z.uuid(), q: z.string().trim().min(1).max(100) })

export type SearchResults = {
  tasks: { number: number; title: string }[]
  deliverables: { id: string; title: string }[]
}

/** Command bar: title search in the current project (top 8 each), server-side. */
export async function searchProject(raw: {
  projectId: string
  q: string
}): Promise<ActionResult<SearchResults>> {
  return runAction(async () => {
    const parsed = input.safeParse(raw)
    if (!parsed.success) return { tasks: [], deliverables: [] }
    const ctx = await requireProjectAction(parsed.data.projectId, "project.view")
    const [tasks, deliverables] = await Promise.all([
      searchTasks(ctx.project.id, parsed.data.q),
      searchDeliverables(ctx.project.id, parsed.data.q, { id: ctx.user.id, role: ctx.role }),
    ])
    return {
      tasks: tasks.map((t) => ({ number: t.number, title: t.title })),
      deliverables: deliverables.map((d) => ({ id: d.id, title: d.title })),
    }
  })
}

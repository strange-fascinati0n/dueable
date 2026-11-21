import { and, asc, eq, isNull } from "drizzle-orm"
import { db } from "@/server/db"
import { milestone, phase } from "@/server/db/schema"
import { type MilestoneRow, type PhaseRow } from "./service"

export async function listPhases(projectId: string): Promise<PhaseRow[]> {
  return db
    .select({ id: phase.id, name: phase.name, startDate: phase.startDate, endDate: phase.endDate })
    .from(phase)
    .where(and(eq(phase.projectId, projectId), isNull(phase.archivedAt)))
    .orderBy(asc(phase.startDate), asc(phase.name))
}

/**
 * Non-archived milestones. `visibleDeliverables` = the viewer's non-archived, permitted deliverables;
 * a link to anything else (archived, or not the Member's) is dropped.
 */
export async function listMilestones(
  projectId: string,
  visibleDeliverables: { id: string; title: string }[],
): Promise<MilestoneRow[]> {
  const rows = await db
    .select({
      id: milestone.id,
      name: milestone.name,
      date: milestone.date,
      deliverableId: milestone.deliverableId,
    })
    .from(milestone)
    .where(and(eq(milestone.projectId, projectId), isNull(milestone.archivedAt)))
    .orderBy(asc(milestone.date), asc(milestone.name))
  const titles = new Map(visibleDeliverables.map((d) => [d.id, d.title]))
  return rows.map((r) => {
    const title = r.deliverableId ? (titles.get(r.deliverableId) ?? null) : null
    return { ...r, deliverableId: title ? r.deliverableId : null, deliverableTitle: title }
  })
}

"use server"

import { and, eq, isNull } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { deliverable, milestone, phase } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import {
  archiveMilestoneInput,
  archivePhaseInput,
  createMilestoneInput,
  createPhaseInput,
  updateMilestoneInput,
  updatePhaseInput,
} from "./schema"

const PHASE_GONE = "This phase isn't available anymore."
const MILESTONE_GONE = "This milestone isn't available anymore."
const DELIVERABLE_GONE = "That deliverable isn't available anymore."

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
}

async function phaseRow(id: string, { includeArchived = false } = {}) {
  const [p] = await db.select().from(phase).where(eq(phase.id, id))
  if (!p || (p.archivedAt && !includeArchived)) throw new ActionError(PHASE_GONE)
  await requireProjectAction(p.projectId, "timeline.edit")
  return p
}

async function milestoneRow(id: string, { includeArchived = false } = {}) {
  const [m] = await db.select().from(milestone).where(eq(milestone.id, id))
  if (!m || (m.archivedAt && !includeArchived)) throw new ActionError(MILESTONE_GONE)
  await requireProjectAction(m.projectId, "timeline.edit")
  return m
}

/** A linked deliverable must be in the same project and not archived. */
async function assertDeliverable(projectId: string, deliverableId: string | null) {
  if (!deliverableId) return
  const [d] = await db
    .select({ id: deliverable.id })
    .from(deliverable)
    .where(
      and(
        eq(deliverable.id, deliverableId),
        eq(deliverable.projectId, projectId),
        isNull(deliverable.archivedAt),
      ),
    )
  if (!d) throw new ActionError(DELIVERABLE_GONE)
}

export async function createPhase(
  input: z.input<typeof createPhaseInput>,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createPhaseInput, input)
    await requireProjectAction(data.projectId, "timeline.edit")
    const [row] = await db
      .insert(phase)
      .values({
        projectId: data.projectId,
        name: data.name,
        startDate: data.startDate,
        endDate: data.endDate,
      })
      .returning({ id: phase.id })
    refresh(data.projectId)
    return { id: row.id }
  })
}

export async function updatePhase(input: z.input<typeof updatePhaseInput>): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(updatePhaseInput, input)
    const p = await phaseRow(data.phaseId)
    await db
      .update(phase)
      .set({ name: data.name, startDate: data.startDate, endDate: data.endDate })
      .where(eq(phase.id, p.id))
    refresh(p.projectId)
  })
}

export async function setPhaseArchived(input: {
  phaseId: string
  archived: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(archivePhaseInput, input)
    const p = await phaseRow(data.phaseId, { includeArchived: true })
    await db
      .update(phase)
      .set({ archivedAt: data.archived ? new Date() : null })
      .where(eq(phase.id, p.id))
    refresh(p.projectId)
  })
}

export async function createMilestone(
  input: z.input<typeof createMilestoneInput>,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createMilestoneInput, input)
    await requireProjectAction(data.projectId, "timeline.edit")
    await assertDeliverable(data.projectId, data.deliverableId)
    const [row] = await db
      .insert(milestone)
      .values({
        projectId: data.projectId,
        name: data.name,
        date: data.date,
        deliverableId: data.deliverableId,
      })
      .returning({ id: milestone.id })
    refresh(data.projectId)
    return { id: row.id }
  })
}

export async function updateMilestone(
  input: z.input<typeof updateMilestoneInput>,
): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(updateMilestoneInput, input)
    const m = await milestoneRow(data.milestoneId)
    await assertDeliverable(m.projectId, data.deliverableId)
    await db
      .update(milestone)
      .set({ name: data.name, date: data.date, deliverableId: data.deliverableId })
      .where(eq(milestone.id, m.id))
    refresh(m.projectId)
  })
}

export async function setMilestoneArchived(input: {
  milestoneId: string
  archived: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(archiveMilestoneInput, input)
    const m = await milestoneRow(data.milestoneId, { includeArchived: true })
    await db
      .update(milestone)
      .set({ archivedAt: data.archived ? new Date() : null })
      .where(eq(milestone.id, m.id))
    refresh(m.projectId)
  })
}

"use server"

import { displayName } from "@/features/profile/service"
import { and, eq, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { report } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { loadReport } from "./queries"
import { createReportInput, rangeInput, reportRef, updateReportInput } from "./schema"
import type { ReportData } from "./service"

const REPORT_GONE = "This report isn't available anymore."

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

/**
 * AI-assisted only while there is a summary; the saving Leader is its reviewer (any summary, so a
 * generated one that hasn't been reviewed yet is the only kind without one).
 */
function summaryFields(v: { summary: string | null; summaryAiAssisted: boolean }, userId: string) {
  const ai = Boolean(v.summary) && v.summaryAiAssisted
  return { summary: v.summary, summaryAiAssisted: ai, summaryById: v.summary ? userId : null }
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}/reports`, "layout")
}

export async function createReport(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(createReportInput, input)
    const ctx = await requireProjectAction(v.projectId, "report.manage")
    const [row] = await db
      .insert(report)
      .values({
        projectId: v.projectId,
        title: v.title,
        startDate: v.from,
        endDate: v.to,
        template: v.template,
        highlights: v.highlights,
        problems: v.problems,
        nextSteps: v.nextSteps,
        ...summaryFields(v, ctx.user.id),
        createdById: ctx.user.id,
      })
      .returning({ id: report.id })
    refresh(v.projectId)
    return { id: row.id }
  })
}

export async function updateReport(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(updateReportInput, input)
    const ctx = await requireProjectAction(v.projectId, "report.manage")
    const rows = await db
      .update(report)
      .set({
        title: v.title,
        startDate: v.from,
        endDate: v.to,
        template: v.template,
        highlights: v.highlights,
        problems: v.problems,
        nextSteps: v.nextSteps,
        ...summaryFields(v, ctx.user.id),
      })
      .where(and(eq(report.id, v.reportId), eq(report.projectId, v.projectId)))
      .returning({ id: report.id, archivedAt: report.archivedAt })
    if (!rows.length || rows[0].archivedAt) throw new ActionError(REPORT_GONE)
    refresh(v.projectId)
    return { id: rows[0].id }
  })
}

async function setArchived(input: unknown, archived: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(reportRef, input)
    await requireProjectAction(v.projectId, "report.manage")
    const rows = await db
      .update(report)
      // Archive/Undo isn't an edit: keep "Updated" and the list order as they were.
      .set({ archivedAt: archived ? new Date() : null, updatedAt: sql`${report.updatedAt}` })
      .where(and(eq(report.id, v.reportId), eq(report.projectId, v.projectId)))
      .returning({ id: report.id })
    if (!rows.length) throw new ActionError(REPORT_GONE)
    refresh(v.projectId)
  })
}

export async function archiveReport(input: unknown): Promise<ActionResult> {
  return setArchived(input, true)
}

export async function restoreReport(input: unknown): Promise<ActionResult> {
  return setArchived(input, false)
}

/** "Mark as reviewed" on a generated summary: the Leader becomes its reviewer. */
export async function markSummaryReviewed(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(reportRef, input)
    const ctx = await requireProjectAction(v.projectId, "report.manage")
    const rows = await db
      .update(report)
      .set({ summaryById: ctx.user.id })
      .where(
        and(
          eq(report.id, v.reportId),
          eq(report.projectId, v.projectId),
          sql`${report.archivedAt} is null`,
          sql`coalesce(${report.summary}, '') <> ''`,
        ),
      )
      .returning({ id: report.id })
    if (!rows.length) throw new ActionError(REPORT_GONE)
    refresh(v.projectId)
  })
}

/** Live preview for the form (read-only; Leaders and Advisers). Notes come from the form itself. */
export async function previewReport(input: unknown): Promise<ActionResult<ReportData>> {
  return runAction(async () => {
    const v = parse(rangeInput, input)
    const ctx = await requireProjectAction(v.projectId, "report.view")
    return loadReport({
      projectId: v.projectId,
      projectName: ctx.project.name,
      title: "",
      range: { from: v.from, to: v.to },
      template: v.template,
      preparedBy: displayName(ctx.user),
      notes: { highlights: null, problems: null, nextSteps: null },
      now: new Date(),
    })
  })
}

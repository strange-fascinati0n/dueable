"use server"

import { and, eq, inArray, isNull } from "drizzle-orm"
import { z } from "zod"
import { recordActivity } from "@/features/activity/record"
import { exportStarted, exportsToday, logExport } from "@/features/export/queries"
import {
  EXPORT_TEXT,
  exportFilePath,
  exportZipName,
  LINK_BATCH,
  limitReached,
  pickFiles,
  PROJECT_AREAS,
  PROJECT_COLUMNS,
  type Row,
  type SkippedFile,
  uniqueNames,
} from "@/features/export/service"
import { canSeeSubmission } from "@/features/submissions/service"
import { manilaToday } from "@/lib/format"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { deliverable, submission, submissionVersion } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { getDownloadUrl } from "@/server/storage"
import { projectExportFiles, projectExportPage } from "./export-queries"

const startInput = z.object({ projectId: z.uuid(), choice: z.enum(["data", "data_and_files"]) })
const partInput = z.object({
  projectId: z.uuid(),
  area: z.enum(PROJECT_AREAS),
  offset: z.number().int().min(0).max(10_000_000),
})
const linksInput = z.object({
  projectId: z.uuid(),
  versionIds: z.array(z.uuid()).min(1).max(LINK_BATCH),
})

export type ExportPlan = {
  zipName: string
  areas: { area: (typeof PROJECT_AREAS)[number]; columns: readonly string[] }[]
  files: { id: string; path: string; size: number }[]
  skipped: SkippedFile[]
}

const exportAction = (projectId: string) =>
  requireProjectAction(projectId, "project.export", { allowArchived: true })

/**
 * Leader starts an export: counts toward today's 5 downloads and is logged in the Activity log.
 * Returns what the browser should fetch; the ZIP is built in the browser.
 */
export async function startExport(input: unknown): Promise<ActionResult<ExportPlan>> {
  return runAction(async () => {
    const parsed = startInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Choose what to export.")
    const { projectId, choice } = parsed.data
    const ctx = await exportAction(projectId)
    const now = new Date()
    const day = manilaToday(now)
    if (limitReached(await exportsToday(ctx.user.id, day))) throw new ActionError(EXPORT_TEXT.limit)

    let files: ExportPlan["files"] = []
    let skipped: SkippedFile[] = []
    if (choice === "data_and_files") {
      const all = await projectExportFiles(projectId)
      const paths = uniqueNames(all.map((f) => exportFilePath(f)))
      const picked = pickFiles(
        all.map((f, i) => ({ id: f.versionId, path: paths[i], size: f.size })),
      )
      files = picked.included
      skipped = picked.skipped
    }

    await logExport({ userId: ctx.user.id, projectId, choice, day })
    await recordActivity({
      projectId,
      actorId: ctx.user.id,
      type: "project_exported",
      payload: { choice },
    })
    console.info("[export] project", projectId, choice)
    return {
      zipName: exportZipName(ctx.project.name, day),
      areas: PROJECT_AREAS.map((area) => ({ area, columns: PROJECT_COLUMNS[area] })),
      files,
      skipped,
    }
  })
}

async function assertStarted(userId: string, projectId: string) {
  if (!(await exportStarted(userId, projectId, new Date())))
    throw new ActionError(EXPORT_TEXT.notStarted)
}

/** One page of one area's rows (each response stays well under 4 MB). */
export async function loadExportPart(
  input: unknown,
): Promise<ActionResult<{ rows: Row[]; next: number | null }>> {
  return runAction(async () => {
    const parsed = partInput.safeParse(input)
    if (!parsed.success) throw new ActionError(EXPORT_TEXT.failed)
    const { projectId, area, offset } = parsed.data
    const ctx = await exportAction(projectId)
    await assertStarted(ctx.user.id, projectId)
    return projectExportPage(projectId, area, offset)
  })
}

/**
 * 5-minute links for a batch of uploaded files, after the same checks as a normal download
 * (member of the project, may see that submission, file version in this project).
 */
export async function exportFileLinks(
  input: unknown,
): Promise<ActionResult<{ id: string; url: string }[]>> {
  return runAction(async () => {
    const parsed = linksInput.safeParse(input)
    if (!parsed.success) throw new ActionError(EXPORT_TEXT.failed)
    const { projectId, versionIds } = parsed.data
    const ctx = await exportAction(projectId)
    await assertStarted(ctx.user.id, projectId)
    const rows = await db
      .select({
        id: submissionVersion.id,
        fileKey: submissionVersion.fileKey,
        fileName: submissionVersion.fileName,
        mimeType: submissionVersion.mimeType,
        submitterId: submission.submitterId,
      })
      .from(submissionVersion)
      .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
      .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
      .where(
        and(
          inArray(submissionVersion.id, versionIds),
          eq(deliverable.projectId, projectId),
          isNull(deliverable.archivedAt),
          eq(submissionVersion.kind, "file"),
        ),
      )
    const viewer = { id: ctx.user.id, role: ctx.role }
    const out: { id: string; url: string }[] = []
    for (const r of rows) {
      if (!r.fileKey || !canSeeSubmission(viewer, r.submitterId)) continue
      out.push({
        id: r.id,
        url: await getDownloadUrl(r.fileKey, {
          fileName: r.fileName ?? "file",
          mimeType: r.mimeType ?? "application/octet-stream",
        }),
      })
    }
    return out
  })
}

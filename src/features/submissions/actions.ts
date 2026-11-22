"use server"

import { and, eq, isNull, max } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { recordActivity } from "@/features/activity/record"
import {
  deliverableAssigneeIds,
  notifyDeliverableAssigned,
  notifyReviewed,
  notifySubmissionReceived,
} from "@/features/notifications/notify"
import { validateLink } from "@/features/tasks/service"
import { manilaDateTime } from "@/lib/format"
import { isSubmissionKey, validateUpload } from "@/lib/upload-rules"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import {
  deliverable,
  deliverableAssignee,
  projectMember,
  submission,
  submissionReview,
  submissionVersion,
} from "@/server/db/schema"
import { assertNotDemo } from "@/server/authz"
import { requireProjectAction } from "@/server/project-access"
import { createUploadUrl, headObjectSize } from "@/server/storage"
import { getDeliverable, listPeople, storedBytes } from "./queries"
import {
  archiveDeliverableInput,
  createDeliverableInput,
  reviewInput,
  submitFileInput,
  submitLinkInput,
  updateDeliverableInput,
  uploadRequestInput,
} from "./schema"
import { assigneesFor, checkReview, checkSubmit } from "./service"

const GONE = "This deliverable isn't available anymore."

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
}

async function deliverableById(id: string) {
  const [d] = await db.select().from(deliverable).where(eq(deliverable.id, id))
  if (!d) throw new ActionError(GONE)
  return d
}

async function writeAssignees(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  projectId: string,
  deliverableId: string,
  mode: "all_members" | "selected",
  ids: string[],
) {
  await tx.delete(deliverableAssignee).where(eq(deliverableAssignee.deliverableId, deliverableId))
  if (mode !== "selected") return
  const members = await tx
    .select({ userId: projectMember.userId, role: projectMember.role })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
  const valid = assigneesFor("selected", ids, members)
  if (valid.length === 0) throw new ActionError("Pick at least one person.")
  await tx.insert(deliverableAssignee).values(valid.map((userId) => ({ deliverableId, userId })))
}

export async function createDeliverable(
  input: z.input<typeof createDeliverableInput>,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(createDeliverableInput, input)
    const ctx = await requireProjectAction(data.projectId, "deliverable.create")
    const dueAt = manilaDateTime(data.dueDate, data.dueTime)
    const id = await db.transaction(async (tx) => {
      const [d] = await tx
        .insert(deliverable)
        .values({
          projectId: data.projectId,
          title: data.title,
          instructions: data.instructions,
          dueAt,
          assignMode: data.assignMode,
          createdById: ctx.user.id,
        })
        .returning({ id: deliverable.id })
      await writeAssignees(tx, data.projectId, d.id, data.assignMode, data.assigneeIds)
      await recordActivity(
        {
          projectId: data.projectId,
          actorId: ctx.user.id,
          type: "deliverable_created",
          deliverableId: d.id,
          payload: { title: data.title },
        },
        tx,
      )
      return d.id
    })
    await notifyDeliverableAssigned({
      actorId: ctx.user.id,
      deliverable: {
        id,
        projectId: data.projectId,
        title: data.title,
        dueAt,
        assignMode: data.assignMode,
      },
      before: [],
    })
    refresh(data.projectId)
    return { id }
  })
}

export async function updateDeliverable(
  input: z.input<typeof updateDeliverableInput>,
): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(updateDeliverableInput, input)
    const d = await deliverableById(data.deliverableId)
    const ctx = await requireProjectAction(d.projectId, "deliverable.edit")
    const before = await deliverableAssigneeIds(d)
    const dueAt = manilaDateTime(data.dueDate, data.dueTime)
    await db.transaction(async (tx) => {
      await tx
        .update(deliverable)
        .set({
          title: data.title,
          instructions: data.instructions,
          dueAt,
          assignMode: data.assignMode,
        })
        .where(eq(deliverable.id, d.id))
      await writeAssignees(tx, d.projectId, d.id, data.assignMode, data.assigneeIds)
    })
    await notifyDeliverableAssigned({
      actorId: ctx.user.id,
      deliverable: {
        id: d.id,
        projectId: d.projectId,
        title: data.title,
        dueAt,
        assignMode: data.assignMode,
      },
      before,
    })
    refresh(d.projectId)
  })
}

export async function setDeliverableArchived(input: {
  deliverableId: string
  archived: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(archiveDeliverableInput, input)
    const d = await deliverableById(data.deliverableId)
    await requireProjectAction(d.projectId, "deliverable.archive")
    await db
      .update(deliverable)
      .set({ archivedAt: data.archived ? new Date() : null })
      .where(eq(deliverable.id, d.id))
    refresh(d.projectId)
  })
}

/** Check the viewer may add a version to this deliverable now. */
async function submitContext(deliverableId: string) {
  const d = await deliverableById(deliverableId)
  if (d.archivedAt) throw new ActionError(GONE)
  const ctx = await requireProjectAction(d.projectId, "submission.submitOwn")
  const people = await listPeople(d)
  const me = people.find((p) => p.userId === ctx.user.id && !p.former)
  const [existing] = await db
    .select()
    .from(submission)
    .where(and(eq(submission.deliverableId, d.id), eq(submission.submitterId, ctx.user.id)))
  const check = checkSubmit({ isAssigned: Boolean(me), status: existing?.status ?? null })
  if (!check.ok) throw new ActionError(check.error)
  return { d, ctx, existing: existing ?? null }
}

/** Step 1 of a file upload: validate and return a 5-minute presigned PUT. */
export async function requestUpload(
  input: z.input<typeof uploadRequestInput>,
): Promise<ActionResult<{ key: string; url: string; mimeType: string }>> {
  return runAction(async () => {
    const data = parse(uploadRequestInput, input)
    const { ctx } = await submitContext(data.deliverableId)
    assertNotDemo(ctx.user, "upload")
    const ticket = await createUploadUrl({ ...data, storedBytes: await storedBytes() })
    if (!ticket.ok) throw new ActionError(ticket.error)
    return { key: ticket.key, url: ticket.url, mimeType: ticket.mimeType }
  })
}

async function addVersion(
  ctx: Awaited<ReturnType<typeof submitContext>>,
  values: Omit<typeof submissionVersion.$inferInsert, "submissionId" | "versionNumber">,
) {
  const { d } = ctx
  const userId = ctx.ctx.user.id
  const saved = await db.transaction(async (tx) => {
    let submissionId = ctx.existing?.id
    if (!submissionId) {
      const [s] = await tx
        .insert(submission)
        .values({ deliverableId: d.id, submitterId: userId, status: "submitted" })
        .returning({ id: submission.id })
      submissionId = s.id
    } else {
      await tx
        .update(submission)
        .set({ status: "submitted" })
        .where(eq(submission.id, submissionId))
    }
    const [{ n }] = await tx
      .select({ n: max(submissionVersion.versionNumber) })
      .from(submissionVersion)
      .where(eq(submissionVersion.submissionId, submissionId))
    const versionNumber = (n ?? 0) + 1
    await tx.insert(submissionVersion).values({ ...values, submissionId, versionNumber })
    await recordActivity(
      {
        projectId: d.projectId,
        actorId: userId,
        type: "submission_submitted",
        deliverableId: d.id,
        submissionId,
        payload: { title: d.title, version: versionNumber },
      },
      tx,
    )
    return { submissionId, versionNumber }
  })
  await notifySubmissionReceived({
    submitterId: userId,
    projectId: d.projectId,
    deliverable: { id: d.id, title: d.title },
    submissionId: saved.submissionId,
    version: saved.versionNumber,
  })
  refresh(d.projectId)
}

/** Step 2 of a file upload: re-check type, size (HEAD) and the app cap, then save the version. */
export async function submitFile(input: z.input<typeof submitFileInput>): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(submitFileInput, input)
    const ctx = await submitContext(data.deliverableId)
    assertNotDemo(ctx.ctx.user, "upload")
    if (!isSubmissionKey(data.key))
      throw new ActionError("Upload failed. Check your connection and try again.")
    const [used] = await db
      .select({ id: submissionVersion.id })
      .from(submissionVersion)
      .where(eq(submissionVersion.fileKey, data.key))
    if (used) throw new ActionError("Upload failed. Check your connection and try again.")
    const size = await headObjectSize(data.key)
    if (!size) throw new ActionError("Upload failed. Check your connection and try again.")
    const check = validateUpload({
      fileName: data.fileName,
      mimeType: data.mimeType,
      size,
      storedBytes: await storedBytes(),
    })
    if (!check.ok) throw new ActionError(check.error)
    await addVersion(ctx, {
      kind: "file",
      fileKey: data.key,
      fileName: check.safeName,
      fileSize: size,
      mimeType: check.mimeType,
      note: data.note || null,
    })
  })
}

export async function submitLink(input: z.input<typeof submitLinkInput>): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(submitLinkInput, input)
    const ctx = await submitContext(data.deliverableId)
    const link = validateLink(data.url)
    if (!link.ok) throw new ActionError(link.error)
    await addVersion(ctx, { kind: "link", linkUrl: link.url, note: data.note || null })
  })
}

export async function reviewSubmission(input: z.input<typeof reviewInput>): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(reviewInput, input)
    const [s] = await db.select().from(submission).where(eq(submission.id, data.submissionId))
    if (!s) throw new ActionError(GONE)
    const d = await getDeliverableById(s.deliverableId)
    const ctx = await requireProjectAction(d.projectId, "submission.review")
    const [latest] = await db
      .select({ id: submissionVersion.id, n: submissionVersion.versionNumber })
      .from(submissionVersion)
      .where(eq(submissionVersion.submissionId, s.id))
      .orderBy(submissionVersion.versionNumber)
      .then((rows) => rows.slice(-1))
    const check = checkReview({
      role: ctx.role,
      versionId: data.versionId,
      latestVersionId: latest?.id ?? null,
      latestVersionNumber: latest?.n ?? 0,
      status: s.status,
      decision: data.decision,
      comment: data.comment,
    })
    if (!check.ok) throw new ActionError(check.error)
    await db.transaction(async (tx) => {
      await tx.insert(submissionReview).values({
        submissionId: s.id,
        versionId: data.versionId,
        reviewerId: ctx.user.id,
        decision: data.decision,
        comment: data.comment || null,
      })
      await tx.update(submission).set({ status: data.decision }).where(eq(submission.id, s.id))
      await recordActivity(
        {
          projectId: d.projectId,
          actorId: ctx.user.id,
          type: "submission_reviewed",
          deliverableId: d.id,
          submissionId: s.id,
          subjectUserId: s.submitterId,
          payload: { title: d.title, decision: data.decision },
        },
        tx,
      )
    })
    await notifyReviewed({
      reviewerId: ctx.user.id,
      submitterId: s.submitterId,
      projectId: d.projectId,
      deliverable: { id: d.id, title: d.title },
      submissionId: s.id,
      decision: data.decision,
    })
    refresh(d.projectId)
  })
}

async function getDeliverableById(id: string) {
  const d = await deliverableById(id)
  const full = await getDeliverable(d.projectId, d.id)
  if (!full) throw new ActionError(GONE)
  return full
}

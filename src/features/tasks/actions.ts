"use server"

import { and, eq, isNull, max, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { recordActivity } from "@/features/activity/record"
import { notifyTaskAssigned } from "@/features/notifications/notify"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import {
  project,
  projectMember,
  task,
  taskChecklistItem,
  taskComment,
  taskLink,
  type TaskStatus,
} from "@/server/db/schema"
import { requireProjectAction, type ProjectContext } from "@/server/project-access"
import {
  archiveTaskInput,
  checklistAddInput,
  checklistArchiveInput,
  checklistToggleInput,
  commentInput,
  createTaskInput,
  linkArchiveInput,
  linkInput,
  moveTaskInput,
  updateTaskInput,
} from "./schema"
import {
  canArchiveTask,
  canAssignTo,
  canCreateTask,
  canEditTask,
  checkMove,
  completedAtFor,
  STATUS_LABEL,
  validateLink,
} from "./service"

const NO_PERMISSION = "You don't have permission to do that."
const TASK_GONE = "This task isn't available anymore."

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
  revalidatePath("/projects")
}

/** Load a task and check the viewer is an active member (write actions refused when archived). */
async function taskContext(taskId: string, { includeArchivedTask = false } = {}) {
  const [t] = await db.select().from(task).where(eq(task.id, taskId))
  if (!t || (t.archivedAt && !includeArchivedTask)) throw new ActionError(TASK_GONE)
  const ctx = await requireProjectAction(t.projectId, "task.comment")
  return { t, ctx }
}

async function assertAssignable(ctx: ProjectContext, assigneeId: string | null) {
  if (!canAssignTo(ctx.role, ctx.user.id, assigneeId)) throw new ActionError(NO_PERMISSION)
  if (!assigneeId) return
  const [m] = await db
    .select({ role: projectMember.role })
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, ctx.project.id),
        eq(projectMember.userId, assigneeId),
        isNull(projectMember.removedAt),
      ),
    )
  if (!m || m.role === "adviser") throw new ActionError("That person can't be assigned tasks.")
}

export async function createTask(
  input: z.input<typeof createTaskInput>,
): Promise<ActionResult<{ number: number }>> {
  return runAction(async () => {
    const data = parse(createTaskInput, input)
    const ctx = await requireProjectAction(data.projectId, "task.create")
    if (!canCreateTask(ctx.role)) throw new ActionError(NO_PERMISSION)
    if (data.status === "done" || data.status === "for_review") throw new ActionError(NO_PERMISSION)
    await assertAssignable(ctx, data.assigneeId)
    const created = await db.transaction(async (tx) => {
      const [{ n }] = await tx
        .update(project)
        .set({ nextTaskNumber: sql`${project.nextTaskNumber} + 1` })
        .where(eq(project.id, data.projectId))
        .returning({ n: sql<number>`${project.nextTaskNumber} - 1` })
      const [row] = await tx
        .insert(task)
        .values({
          projectId: data.projectId,
          number: Number(n),
          title: data.title,
          assigneeId: data.assigneeId,
          dueDate: data.dueDate,
          priority: data.priority,
          status: data.status,
          createdById: ctx.user.id,
        })
        .returning({ id: task.id, number: task.number })
      await recordActivity(
        {
          projectId: data.projectId,
          actorId: ctx.user.id,
          type: "task_created",
          taskId: row.id,
          payload: { number: row.number, title: data.title },
        },
        tx,
      )
      return row
    })
    await notifyTaskAssigned({
      actorId: ctx.user.id,
      projectId: data.projectId,
      task: { id: created.id, number: created.number, title: data.title },
      before: null,
      after: data.assigneeId,
    })
    refresh(data.projectId)
    return { number: created.number }
  })
}

export async function updateTask(input: z.input<typeof updateTaskInput>): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(updateTaskInput, input)
    const { t, ctx } = await taskContext(data.taskId)
    if (!canEditTask(ctx.role, t, ctx.user.id)) throw new ActionError(NO_PERMISSION)
    const patch: Partial<typeof task.$inferInsert> = {}
    if (data.title !== undefined) patch.title = data.title
    if (data.description !== undefined) patch.description = data.description?.trim() || null
    if (data.dueDate !== undefined) patch.dueDate = data.dueDate
    if (data.priority !== undefined) patch.priority = data.priority
    const assigneeChanged = data.assigneeId !== undefined && data.assigneeId !== t.assigneeId
    if (assigneeChanged) {
      await assertAssignable(ctx, data.assigneeId ?? null)
      patch.assigneeId = data.assigneeId ?? null
    }
    if (Object.keys(patch).length === 0) return
    await db.transaction(async (tx) => {
      await tx.update(task).set(patch).where(eq(task.id, t.id))
      if (assigneeChanged && data.assigneeId) {
        await recordActivity(
          {
            projectId: t.projectId,
            actorId: ctx.user.id,
            type: "task_assigned",
            taskId: t.id,
            subjectUserId: data.assigneeId,
            payload: { number: t.number, title: patch.title ?? t.title },
          },
          tx,
        )
      }
    })
    if (assigneeChanged) {
      await notifyTaskAssigned({
        actorId: ctx.user.id,
        projectId: t.projectId,
        task: { id: t.id, number: t.number, title: patch.title ?? t.title },
        before: t.assigneeId,
        after: data.assigneeId ?? null,
      })
    }
    refresh(t.projectId)
  })
}

export async function moveTask(input: {
  taskId: string
  status: TaskStatus
}): Promise<ActionResult<{ number: number; label: string }>> {
  return runAction(async () => {
    const data = parse(moveTaskInput, input)
    const { t, ctx } = await taskContext(data.taskId)
    const check = checkMove(ctx.role, t, ctx.user.id, data.status)
    if (!check.ok) throw new ActionError(check.error)
    if (t.status !== data.status) {
      await db.transaction(async (tx) => {
        await tx
          .update(task)
          .set({
            status: data.status,
            completedAt: completedAtFor(t.status, data.status, t.completedAt, new Date()),
          })
          .where(eq(task.id, t.id))
        await recordActivity(
          {
            projectId: t.projectId,
            actorId: ctx.user.id,
            type: data.status === "done" ? "task_done" : "task_moved",
            taskId: t.id,
            payload: { number: t.number, title: t.title, status: data.status },
          },
          tx,
        )
      })
      refresh(t.projectId)
    }
    return { number: t.number, label: STATUS_LABEL[data.status] }
  })
}

export async function setTaskArchived(input: {
  taskId: string
  archived: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(archiveTaskInput, input)
    const { t, ctx } = await taskContext(data.taskId, { includeArchivedTask: true })
    if (!canArchiveTask(ctx.role, t, ctx.user.id)) throw new ActionError(NO_PERMISSION)
    await db
      .update(task)
      .set({ archivedAt: data.archived ? new Date() : null })
      .where(eq(task.id, t.id))
    refresh(t.projectId)
  })
}

// --- Subtasks -------------------------------------------------------------------------------

async function checklistContext(itemId: string) {
  const [item] = await db.select().from(taskChecklistItem).where(eq(taskChecklistItem.id, itemId))
  if (!item) throw new ActionError(TASK_GONE)
  const res = await taskContext(item.taskId)
  if (!canEditTask(res.ctx.role, res.t, res.ctx.user.id)) throw new ActionError(NO_PERMISSION)
  return { item, ...res }
}

export async function addChecklistItem(input: {
  taskId: string
  text: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(checklistAddInput, input)
    const { t, ctx } = await taskContext(data.taskId)
    if (!canEditTask(ctx.role, t, ctx.user.id)) throw new ActionError(NO_PERMISSION)
    const [{ m }] = await db
      .select({ m: max(taskChecklistItem.position) })
      .from(taskChecklistItem)
      .where(eq(taskChecklistItem.taskId, t.id))
    await db
      .insert(taskChecklistItem)
      .values({ taskId: t.id, text: data.text, position: (m ?? 0) + 1 })
    refresh(t.projectId)
  })
}

export async function toggleChecklistItem(input: {
  itemId: string
  done: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(checklistToggleInput, input)
    const { item, t } = await checklistContext(data.itemId)
    await db
      .update(taskChecklistItem)
      .set({ doneAt: data.done ? new Date() : null })
      .where(eq(taskChecklistItem.id, item.id))
    refresh(t.projectId)
  })
}

export async function setChecklistItemArchived(input: {
  itemId: string
  archived: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(checklistArchiveInput, input)
    const { item, t } = await checklistContext(data.itemId)
    await db
      .update(taskChecklistItem)
      .set({ archivedAt: data.archived ? new Date() : null })
      .where(eq(taskChecklistItem.id, item.id))
    refresh(t.projectId)
  })
}

// --- Comments & links -----------------------------------------------------------------------

export async function addComment(input: { taskId: string; body: string }): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(commentInput, input)
    const { t, ctx } = await taskContext(data.taskId)
    await db.transaction(async (tx) => {
      await tx.insert(taskComment).values({ taskId: t.id, authorId: ctx.user.id, body: data.body })
      await recordActivity(
        {
          projectId: t.projectId,
          actorId: ctx.user.id,
          type: "comment_added",
          taskId: t.id,
          payload: { number: t.number, title: t.title },
        },
        tx,
      )
    })
    refresh(t.projectId)
  })
}

export async function addLink(input: {
  taskId: string
  url: string
  label?: string | null
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(linkInput, input)
    const { t, ctx } = await taskContext(data.taskId)
    if (!canEditTask(ctx.role, t, ctx.user.id)) throw new ActionError(NO_PERMISSION)
    const link = validateLink(data.url, data.label)
    if (!link.ok) throw new ActionError(link.error)
    await db
      .insert(taskLink)
      .values({ taskId: t.id, url: link.url, label: link.label, addedById: ctx.user.id })
    refresh(t.projectId)
  })
}

export async function removeLink(input: { linkId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(linkArchiveInput, input)
    const [l] = await db.select().from(taskLink).where(eq(taskLink.id, data.linkId))
    if (!l) throw new ActionError(TASK_GONE)
    const { t, ctx } = await taskContext(l.taskId)
    if (!canEditTask(ctx.role, t, ctx.user.id)) throw new ActionError(NO_PERMISSION)
    await db.update(taskLink).set({ archivedAt: new Date() }).where(eq(taskLink.id, l.id))
    refresh(t.projectId)
  })
}

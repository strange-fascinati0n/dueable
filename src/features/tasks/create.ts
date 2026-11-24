// Shared task creation (number allocation, insert, activity, assignee notification) used by
// createTask and by meeting action items. Not a "use server" module: call it from actions only.
import { and, eq, isNull, sql } from "drizzle-orm"
import { recordActivity } from "@/features/activity/record"
import { notifyTaskAssigned } from "@/features/notifications/notify"
import { ActionError } from "@/server/action"
import { db } from "@/server/db"
import {
  project,
  projectMember,
  task,
  type TaskPriority,
  type TaskStatus,
} from "@/server/db/schema"
import type { ProjectContext } from "@/server/project-access"
import { canAssignTo } from "./service"

export const NO_PERMISSION = "You don't have permission to do that."
export const NOT_ASSIGNABLE = "That person can't be assigned tasks."

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Assignee must be allowed for this role and an active, non-Adviser member. */
export async function assertAssignable(
  ctx: ProjectContext,
  assigneeId: string | null,
  notAssignable = NOT_ASSIGNABLE,
) {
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
  if (!m || m.role === "adviser") throw new ActionError(notAssignable)
}

export type NewTask = {
  title: string
  assigneeId: string | null
  dueDate: string | null
  priority: TaskPriority
  status: TaskStatus
  description?: string | null
  /** Created from a meeting's notes (co-pilot). */
  sourceMeetingId?: string | null
}

/** Allocate the next number and insert the task + "task_created" activity inside `tx`. */
export async function insertTask(tx: Tx, ctx: ProjectContext, data: NewTask) {
  const [{ n }] = await tx
    .update(project)
    .set({ nextTaskNumber: sql`${project.nextTaskNumber} + 1` })
    .where(eq(project.id, ctx.project.id))
    .returning({ n: sql<number>`${project.nextTaskNumber} - 1` })
  const [row] = await tx
    .insert(task)
    .values({
      projectId: ctx.project.id,
      number: Number(n),
      title: data.title,
      description: data.description ?? null,
      assigneeId: data.assigneeId,
      dueDate: data.dueDate,
      priority: data.priority,
      status: data.status,
      createdById: ctx.user.id,
      sourceMeetingId: data.sourceMeetingId ?? null,
    })
    .returning({ id: task.id, number: task.number })
  await recordActivity(
    {
      projectId: ctx.project.id,
      actorId: ctx.user.id,
      type: "task_created",
      taskId: row.id,
      payload: { number: row.number, title: data.title },
    },
    tx,
  )
  return row
}

/** After the transaction commits: tell the assignee. */
export async function afterTaskCreated(
  ctx: ProjectContext,
  created: { id: string; number: number },
  data: { title: string; assigneeId: string | null },
) {
  await notifyTaskAssigned({
    actorId: ctx.user.id,
    projectId: ctx.project.id,
    task: { id: created.id, number: created.number, title: data.title },
    before: null,
    after: data.assigneeId,
  })
}

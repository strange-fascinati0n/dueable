import { and, asc, eq, ilike, inArray, isNull, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { personName, personImage } from "@/server/db/person"
import {
  projectMember,
  task,
  taskChecklistItem,
  taskComment,
  taskLink,
  user,
  type TaskPriority,
  type TaskStatus,
} from "@/server/db/schema"

export type TaskCard = {
  id: string
  number: number
  title: string
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  assigneeId: string | null
  assigneeName: string | null
  assigneeImage: string | null
  createdById: string
  checklistDone: number
  checklistTotal: number
  commentCount: number
  /** Risk tag for this viewer (set by the page from copilot/warnings taskTag; High/Medium only). */
  risk?: "high" | "medium" | null
}

export type TaskFilters = {
  assignee?: "me" | "unassigned" | string
  priority?: TaskPriority
  q?: string
}

export async function listTasks(
  projectId: string,
  viewerId: string,
  f: TaskFilters = {},
): Promise<TaskCard[]> {
  const where = [eq(task.projectId, projectId), isNull(task.archivedAt)]
  if (f.assignee === "me") where.push(eq(task.assigneeId, viewerId))
  else if (f.assignee === "unassigned") where.push(isNull(task.assigneeId))
  else if (f.assignee) where.push(eq(task.assigneeId, f.assignee))
  if (f.priority) where.push(eq(task.priority, f.priority))
  if (f.q?.trim()) where.push(ilike(task.title, `%${f.q.trim().replace(/[%_\\]/g, "\\$&")}%`))

  const rows = await db
    .select({
      id: task.id,
      number: task.number,
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate,
      assigneeId: task.assigneeId,
      assigneeName: personName(user),
      assigneeImage: personImage(user),
      createdById: task.createdById,
      checklistDone:
        sql<number>`(select count(*) from task_checklist_item ci where ci.task_id = "task"."id" and ci.archived_at is null and ci.done_at is not null)`.mapWith(
          Number,
        ),
      checklistTotal:
        sql<number>`(select count(*) from task_checklist_item ci where ci.task_id = "task"."id" and ci.archived_at is null)`.mapWith(
          Number,
        ),
      commentCount:
        sql<number>`(select count(*) from task_comment tc where tc.task_id = "task"."id" and tc.archived_at is null)`.mapWith(
          Number,
        ),
    })
    .from(task)
    .leftJoin(user, eq(user.id, task.assigneeId))
    .where(and(...where))
  return rows
}

const creator = alias(user, "creator")

export async function getTaskDetail(projectId: string, number: number) {
  const [t] = await db
    .select({
      task,
      assigneeName: personName(user),
      assigneeImage: personImage(user),
      creatorName: personName(creator),
    })
    .from(task)
    .leftJoin(user, eq(user.id, task.assigneeId))
    .innerJoin(creator, eq(creator.id, task.createdById))
    .where(and(eq(task.projectId, projectId), eq(task.number, number), isNull(task.archivedAt)))
  if (!t) return null
  const [checklist, comments, links] = await Promise.all([
    db
      .select()
      .from(taskChecklistItem)
      .where(and(eq(taskChecklistItem.taskId, t.task.id), isNull(taskChecklistItem.archivedAt)))
      .orderBy(asc(taskChecklistItem.position), asc(taskChecklistItem.createdAt)),
    db
      .select({
        id: taskComment.id,
        body: taskComment.body,
        createdAt: taskComment.createdAt,
        authorId: taskComment.authorId,
        authorName: personName(user),
        authorImage: personImage(user),
      })
      .from(taskComment)
      .innerJoin(user, eq(user.id, taskComment.authorId))
      .where(and(eq(taskComment.taskId, t.task.id), isNull(taskComment.archivedAt)))
      .orderBy(asc(taskComment.createdAt)),
    db
      .select()
      .from(taskLink)
      .where(and(eq(taskLink.taskId, t.task.id), isNull(taskLink.archivedAt)))
      .orderBy(asc(taskLink.createdAt)),
  ])
  return { ...t, checklist, comments, links }
}

export type TaskDetail = NonNullable<Awaited<ReturnType<typeof getTaskDetail>>>

/** Active members who can hold tasks (Leaders and Members). */
export async function listAssignable(projectId: string) {
  return db
    .select({
      id: user.id,
      name: personName(user),
      image: personImage(user),
      role: projectMember.role,
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(
      and(
        eq(projectMember.projectId, projectId),
        isNull(projectMember.removedAt),
        inArray(projectMember.role, ["leader", "member"]),
      ),
    )
    .orderBy(asc(personName(user)))
}

export async function getTaskRow(taskId: string) {
  const [t] = await db.select().from(task).where(eq(task.id, taskId))
  return t ?? null
}

export async function searchTasks(projectId: string, q: string, limit = 8) {
  return db
    .select({ id: task.id, number: task.number, title: task.title, status: task.status })
    .from(task)
    .where(
      and(
        eq(task.projectId, projectId),
        isNull(task.archivedAt),
        ilike(task.title, `%${q.trim().replace(/[%_\\]/g, "\\$&")}%`),
      ),
    )
    .orderBy(asc(task.number))
    .limit(limit)
}

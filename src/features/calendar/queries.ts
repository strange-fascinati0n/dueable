import { and, eq, gte, isNotNull, isNull, lte } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { listDeliverables } from "@/features/submissions/queries"
import { db } from "@/server/db"
import { personName, personImage } from "@/server/db/person"
import { task, user, type MemberRole } from "@/server/db/schema"
import { type CalDeliverable, type CalTask, deliverableDay } from "./service"

const creator = alias(user, "creator")

/** Non-archived tasks due within [from, to] (Manila days). All roles see all tasks, as on the board. */
export async function calendarTasks(
  projectId: string,
  from: string,
  to: string,
): Promise<CalTask[]> {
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
      creatorName: personName(creator),
    })
    .from(task)
    .leftJoin(user, eq(user.id, task.assigneeId))
    .innerJoin(creator, eq(creator.id, task.createdById))
    .where(
      and(
        eq(task.projectId, projectId),
        isNull(task.archivedAt),
        isNotNull(task.dueDate),
        gte(task.dueDate, from),
        lte(task.dueDate, to),
      ),
    )
  return rows.map((r) => ({
    kind: "task",
    id: r.id,
    number: r.number,
    title: r.title,
    status: r.status,
    priority: r.priority,
    day: r.dueDate!,
    assigneeId: r.assigneeId,
    assigneeName: r.assigneeName,
    assigneeImage: r.assigneeImage,
    createdById: r.createdById,
    ownerName: r.assigneeName ?? r.creatorName,
  }))
}

/**
 * Non-archived deliverables the viewer may see: Leaders/Advisers all; Members only those assigned to
 * them (or that they already submitted to) — the same rule as Submissions. Filtered here, on the server.
 */
export async function calendarDeliverables(
  projectId: string,
  viewer: { id: string; role: MemberRole },
): Promise<CalDeliverable[]> {
  const all = await listDeliverables(projectId, viewer)
  const visible = viewer.role === "member" ? all.filter((d) => d.assignedToMe || d.myStatus) : all
  return visible.map((d) => ({
    kind: "deliverable",
    id: d.id,
    title: d.title,
    dueAt: d.dueAt,
    day: deliverableDay(d.dueAt),
    assignedToMe: d.assignedToMe,
  }))
}

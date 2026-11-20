import type { Metadata } from "next"
import { TaskPanel } from "@/features/tasks/components/task-panel"
import { TasksView } from "@/features/tasks/components/tasks-view"
import {
  getTaskDetail,
  listAssignable,
  listTasks,
  type TaskFilters,
} from "@/features/tasks/queries"
import { manilaToday } from "@/lib/format"
import { db } from "@/server/db"
import { task } from "@/server/db/schema"
import { requirePermission } from "@/server/project-access"
import { and, count, eq, isNull } from "drizzle-orm"

export const metadata: Metadata = { title: "Tasks" }

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined)

export default async function TasksPage({ params, searchParams }: PageProps<"/p/[id]/tasks">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "task.view")
  const priority = str(sp.priority)
  const filters: TaskFilters = {
    assignee: str(sp.assignee),
    priority:
      priority === "high" || priority === "medium" || priority === "low" ? priority : undefined,
    q: str(sp.q),
  }
  if (
    filters.assignee &&
    filters.assignee !== "me" &&
    filters.assignee !== "unassigned" &&
    !/^[0-9a-f-]{36}$/.test(filters.assignee)
  ) {
    filters.assignee = undefined
  }
  const taskNumber = Number(str(sp.task))
  const [tasks, members, detail, [{ n }]] = await Promise.all([
    listTasks(id, ctx.user.id, filters),
    listAssignable(id),
    Number.isInteger(taskNumber) && taskNumber > 0
      ? getTaskDetail(id, taskNumber)
      : Promise.resolve(null),
    db
      .select({ n: count() })
      .from(task)
      .where(and(eq(task.projectId, id), isNull(task.archivedAt))),
  ])
  const viewer = { id: ctx.user.id, role: ctx.role }
  const readOnly = Boolean(ctx.project.archivedAt)
  const today = manilaToday()

  return (
    <>
      <TasksView
        projectId={id}
        tasks={tasks}
        members={members}
        viewer={viewer}
        readOnly={readOnly}
        today={today}
        hasAnyTasks={n > 0}
      />
      <TaskPanel
        detail={detail}
        viewer={viewer}
        members={members}
        readOnly={readOnly}
        today={today}
      />
    </>
  )
}

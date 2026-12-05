import type { Metadata } from "next"
import { TaskPanel } from "@/features/tasks/components/task-panel"
import { TasksView } from "@/features/tasks/components/tasks-view"
import {
  getTaskDetail,
  listAssignable,
  listTasks,
  type TaskFilters,
} from "@/features/tasks/queries"
import { loadRiskInputsLite } from "@/features/copilot/queries"
import { computeRisks } from "@/features/copilot/risk"
import { taskRiskMap, taskTag } from "@/features/copilot/warnings"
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
  const viewer = { id: ctx.user.id, role: ctx.role }
  const [rows, members, detail, [{ n }], risks] = await Promise.all([
    listTasks(id, ctx.user.id, filters),
    listAssignable(id),
    Number.isInteger(taskNumber) && taskNumber > 0
      ? getTaskDetail(id, taskNumber)
      : Promise.resolve(null),
    db
      .select({ n: count() })
      .from(task)
      .where(and(eq(task.projectId, id), isNull(task.archivedAt))),
    // Risk tags (decision 84): same rules as Early warnings; Members get only their own tasks.
    loadRiskInputsLite(id, viewer).then((inputs) =>
      taskRiskMap(computeRisks({ ...inputs, today: manilaToday() }), viewer),
    ),
  ])
  // Cards and rows: High/Medium only (taskTag never returns Low for "card").
  const tasks = rows.map((t) => {
    const level = taskTag(risks[t.id], t, viewer, "card")?.level
    return { ...t, risk: level === "high" || level === "medium" ? level : null }
  })
  const riskTag = detail ? taskTag(risks[detail.task.id], detail.task, viewer, "panel") : null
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
        risk={riskTag}
      />
    </>
  )
}

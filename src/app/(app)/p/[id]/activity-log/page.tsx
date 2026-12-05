import type { Metadata } from "next"
import { AreaHeader } from "@/components/shell/area-header"
import { ActivityLog } from "@/features/activity/components/activity-log"
import { listActivityLog } from "@/features/activity/queries"
import { toLogItem } from "@/features/activity/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Activity log" }

/** Team › Activity log: Leaders only (others get a 404, like Settings). Archived = same list. */
export default async function ActivityLogPage({ params }: PageProps<"/p/[id]/activity-log">) {
  const { id } = await params
  const ctx = await requirePermission(id, "project.activityLog")
  const page = await listActivityLog(id)
  return (
    <div className="flex flex-col gap-6">
      <AreaHeader projectId={id} area="team" role={ctx.role} active="activityLog" />
      <div className="max-w-3xl">
        <ActivityLog
          // Remount when a refresh brings newer entries (the list keeps "Load more" pages in state).
          key={page.rows[0]?.id ?? "empty"}
          projectId={id}
          initial={page.rows.map(toLogItem)}
          more={page.more}
        />
      </div>
    </div>
  )
}

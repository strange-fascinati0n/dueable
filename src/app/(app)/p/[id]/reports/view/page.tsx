import { displayName } from "@/features/profile/service"
import type { Metadata } from "next"
import { ReportToolbar } from "@/features/reports/components/report-toolbar"
import { ReportView } from "@/features/reports/components/report-view"
import { ViewControls } from "@/features/reports/components/view-controls"
import { loadReport } from "@/features/reports/queries"
import { defaultTitle, parseViewParams, reportControls } from "@/features/reports/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Report" }

/** Unsaved ("quick") report for any range: Leaders and Advisers. */
export default async function ReportViewPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/reports/view">) {
  const { id } = await params
  const ctx = await requirePermission(id, "report.view")
  const now = new Date()
  const sp = await searchParams
  const { from, to, template } = parseViewParams(sp, now)
  const range = { from, to }
  const archived = Boolean(ctx.project.archivedAt)
  const controls = reportControls(ctx.role, archived, false)
  const data = await loadReport({
    projectId: id,
    projectName: ctx.project.name,
    title: defaultTitle(range, now),
    range,
    template,
    preparedBy: displayName(ctx.user),
    notes: { highlights: null, problems: null, nextSteps: null },
    now,
  })
  const saveAsHref = `/p/${id}/reports/new?from=${from}&to=${to}&template=${template}`
  return (
    <div className="flex flex-col gap-6">
      <ViewControls
        projectId={id}
        range={range}
        template={template}
        nowMs={now.getTime()}
        custom={sp.custom === "1"}
      />
      <ReportView
        data={data}
        showEmptyNotes={false}
        actions={<ReportToolbar projectId={id} controls={controls} saveAsHref={saveAsHref} />}
      />
    </div>
  )
}

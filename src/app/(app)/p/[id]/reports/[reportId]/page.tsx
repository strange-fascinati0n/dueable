import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { ReportToolbar } from "@/features/reports/components/report-toolbar"
import { ReportView } from "@/features/reports/components/report-view"
import { getReport, loadReport } from "@/features/reports/queries"
import { reportControls } from "@/features/reports/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Report" }

export default async function ReportPage({ params }: PageProps<"/p/[id]/reports/[reportId]">) {
  const { id, reportId } = await params
  const ctx = await requirePermission(id, "report.view")
  if (!z.uuid().safeParse(reportId).success) notFound()
  const r = await getReport(id, reportId)
  if (!r) notFound()
  const now = new Date()
  const archived = Boolean(ctx.project.archivedAt)
  const controls = reportControls(ctx.role, archived, true)
  const data = await loadReport({
    projectId: id,
    projectName: ctx.project.name,
    title: r.title,
    range: { from: r.startDate, to: r.endDate },
    template: r.template,
    preparedBy: r.createdByName,
    notes: { highlights: r.highlights, problems: r.problems, nextSteps: r.nextSteps },
    now,
  })
  return (
    <ReportView
      data={data}
      showEmptyNotes={controls.showEmptyNotes}
      actions={<ReportToolbar projectId={id} reportId={r.id} controls={controls} />}
    />
  )
}

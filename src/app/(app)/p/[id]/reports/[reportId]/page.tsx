import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { ReportForm } from "@/features/reports/components/report-form"
import { ReportToolbar } from "@/features/reports/components/report-toolbar"
import { ReportView } from "@/features/reports/components/report-view"
import { ReviewActions } from "@/features/reports/components/review-actions"
import { getReport, loadReport } from "@/features/reports/queries"
import { matchQuickPick, reportControls, reviewState } from "@/features/reports/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Report" }

/** Saved report; `?edit=1` shows the form to Leaders of writable projects (others see the report). */
export default async function ReportPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/reports/[reportId]">) {
  const { id, reportId } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "report.view")
  if (!z.uuid().safeParse(reportId).success) notFound()
  const r = await getReport(id, reportId)
  if (!r) notFound()
  const now = new Date()
  const archived = Boolean(ctx.project.archivedAt)
  const controls = reportControls(ctx.role, archived, true)
  const range = { from: r.startDate, to: r.endDate }
  const notes = { highlights: r.highlights, problems: r.problems, nextSteps: r.nextSteps }

  if (sp.edit === "1" && controls.edit) {
    return (
      <ReportForm
        projectId={id}
        reportId={r.id}
        nowMs={now.getTime()}
        cancelHref={`/p/${id}/reports/${r.id}`}
        initial={{
          title: r.title,
          period: { ...range, pick: matchQuickPick(range, now) ?? "custom" },
          template: r.template,
          notes,
          summary: r.summary ?? "",
          summaryAiAssisted: r.summaryAiAssisted,
        }}
      />
    )
  }

  const state = reviewState(r)
  const data = await loadReport({
    projectId: id,
    projectName: ctx.project.name,
    title: r.title,
    range,
    template: r.template,
    preparedBy: r.createdByName,
    notes,
    now,
  })
  return (
    <ReportView
      data={{
        ...data,
        summaryText: r.summary,
        summaryAiBy:
          r.summaryAiAssisted && r.summaryById ? (r.summaryByName ?? "Deleted user") : null,
        summaryState: state,
        summaryAiAssisted: r.summaryAiAssisted,
      }}
      reviewActions={
        controls.edit && state !== "reviewed" && state !== "none" ? (
          <ReviewActions projectId={id} reportId={r.id} />
        ) : null
      }
      showEmptyNotes={controls.showEmptyNotes}
      actions={<ReportToolbar projectId={id} reportId={r.id} controls={controls} />}
    />
  )
}

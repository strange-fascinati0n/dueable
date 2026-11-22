import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ReportForm } from "@/features/reports/components/report-form"
import { checkRange, defaultTitle, matchQuickPick, quickRange } from "@/features/reports/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "New report" }

/** New report (Leaders, writable projects). "Save as report" prefills ?from&to&template. */
export default async function NewReportPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/reports/new">) {
  const { id } = await params
  const ctx = await requirePermission(id, "report.manage")
  if (ctx.project.archivedAt) notFound()
  const sp = await searchParams
  const now = new Date()
  const from = typeof sp.from === "string" ? sp.from : ""
  const to = typeof sp.to === "string" ? sp.to : ""
  const range = checkRange(from, to) === null ? { from, to } : quickRange("last_month", now)
  return (
    <ReportForm
      projectId={id}
      nowMs={now.getTime()}
      cancelHref={`/p/${id}/reports`}
      initial={{
        title: defaultTitle(range, now),
        period: { ...range, pick: matchQuickPick(range, now) ?? "custom" },
        template: sp.template === "funder" ? "funder" : "adviser",
        notes: { highlights: null, problems: null, nextSteps: null },
      }}
    />
  )
}

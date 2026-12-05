import { ChevronRight, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AreaHeader } from "@/components/shell/area-header"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { GenerateReportButton } from "@/features/reports/components/generate-report-button"
import { TemplatePill } from "@/features/reports/components/template-pill"
import { listReports, projectHasWork } from "@/features/reports/queries"
import {
  listView,
  QUICK_LABEL,
  QUICK_PICKS,
  quickRange,
  rangeText,
  viewHref,
} from "@/features/reports/service"
import { formatShortDate } from "@/lib/format"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Reports" }

export default async function ReportsPage({ params, searchParams }: PageProps<"/p/[id]/reports">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "report.view")
  const now = new Date()
  const [reports, hasWork] = await Promise.all([listReports(id), projectHasWork(id)])
  const view = listView({
    role: ctx.role,
    archived: Boolean(ctx.project.archivedAt),
    emptyProject: !hasWork,
    savedCount: reports.length,
  })
  const newHref = `/p/${id}/reports/new`

  return (
    <div className="flex flex-col gap-8">
      <AreaHeader
        projectId={id}
        area="insights"
        role={ctx.role}
        active="reports"
        actions={
          view.newButton ? (
            <div className="flex flex-wrap items-center gap-2">
              {can(ctx.role, "copilot.reportDraft") ? (
                <GenerateReportButton projectId={id} autoStart={sp.generate === "1"} />
              ) : null}
              <Button asChild>
                <Link href={newHref}>
                  <Plus aria-hidden /> New report
                </Link>
              </Button>
            </div>
          ) : null
        }
      />

      {reports.length ? (
        <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-card">
          {reports.map((r) => (
            <li key={r.id}>
              <Link
                href={`/p/${id}/reports/${r.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-accent"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium break-words">{r.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>{rangeText({ from: r.startDate, to: r.endDate })}</span>
                    <TemplatePill template={r.template} />
                    <span>Updated {formatShortDate(r.updatedAt, now)}</span>
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : view.emptyText ? (
        <EmptyState title={view.emptyText} className="rounded-xl border bg-card py-10">
          {view.newButton ? (
            <Button asChild>
              <Link href={newHref}>
                <Plus aria-hidden /> New report
              </Link>
            </Button>
          ) : null}
        </EmptyState>
      ) : null}

      {view.quick ? (
        <section className="flex flex-col gap-3" aria-labelledby="quick-h">
          <div className="flex flex-col gap-1">
            <h2 id="quick-h" className="text-title">
              Quick report
            </h2>
            <p className="text-sm text-muted-foreground">
              See the numbers for a period without saving a report.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {QUICK_PICKS.map((p) => (
              <Button key={p} asChild variant="outline">
                <Link href={viewHref(id, quickRange(p, now), "adviser")}>{QUICK_LABEL[p]}</Link>
              </Button>
            ))}
            <Button asChild variant="outline" className="col-span-2">
              <Link href={`/p/${id}/reports/view?custom=1`}>Custom range</Link>
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  )
}

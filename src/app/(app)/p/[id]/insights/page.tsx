import type { Metadata } from "next"
import { AreaHeader } from "@/components/shell/area-header"
import { locate } from "@/components/shell/nav-model"
import { EmptyState } from "@/components/empty-state"
import { BriefLoader } from "@/features/copilot/components/brief-loader"
import { RiskSection } from "@/features/copilot/components/risk-section"
import { loadRiskInputs } from "@/features/copilot/queries"
import { riskPanel } from "@/features/copilot/view"
import {
  ContributionCard,
  ContributionCards,
  ContributionTable,
} from "@/features/insights/components/contribution"
import { DownloadPdfButton } from "@/components/download-pdf"
import { RangeSwitch } from "@/features/insights/components/range-switch"
import { WorkloadChart } from "@/features/insights/components/workload-chart"
import { projectInsights } from "@/features/insights/queries"
import { EMPTY_PROJECT, parseRange, RANGE_PRINT_LABEL } from "@/features/insights/service"
import { PeerSection } from "@/features/peer-review/components/peer-section"
import { peerSection } from "@/features/peer-review/queries"
import { defaultRoundTitle } from "@/features/peer-review/service"
import { formatDateTime } from "@/lib/format"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Insights" }

export default async function InsightsPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/insights">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "project.view")
  const range = parseRange(sp.range)
  const tab = locate(`/p/${id}/insights`, sp).tab === "peer" ? "peer" : "contribution"
  const now = new Date()
  const seeAll = can(ctx.role, "insights.viewAll")
  const archived = Boolean(ctx.project.archivedAt)
  const showRisks = tab === "contribution" && can(ctx.role, "copilot.risks.view")
  const [insights, peer, risks] = await Promise.all([
    tab === "contribution"
      ? projectInsights(id, { id: ctx.user.id, seeAll }, range, now)
      : Promise.resolve(null),
    tab === "peer"
      ? peerSection(id, { id: ctx.user.id, role: ctx.role }, archived)
      : Promise.resolve(null),
    showRisks
      ? loadRiskInputs(ctx, now).then((inputs) => riskPanel(ctx, inputs, now))
      : Promise.resolve(null),
  ])
  const mine = seeAll || !insights ? null : (insights.rows[0] ?? null)

  return (
    <div className="flex flex-col gap-8">
      <div className="hidden flex-col gap-0.5 print:flex" data-print="header">
        <p className="text-title font-semibold">{ctx.project.name}</p>
        <p className="text-sm">
          {tab === "peer"
            ? `Insights · Peer evaluation · As of ${formatDateTime(now)}`
            : `Insights · Contribution · ${RANGE_PRINT_LABEL[range]} · As of ${formatDateTime(now)}`}
        </p>
      </div>

      <AreaHeader
        projectId={id}
        area="insights"
        role={ctx.role}
        active={tab}
        actions={
          <>
            {tab === "contribution" ? <RangeSwitch value={range} /> : null}
            {tab === "contribution" || ctx.role !== "member" ? <DownloadPdfButton /> : null}
          </>
        }
      />

      {risks && insights && !insights.empty ? (
        <>
          <RiskSection projectId={id} panel={risks} />
          {risks.needsBrief ? <BriefLoader projectId={id} /> : null}
        </>
      ) : null}

      {insights ? (
        <section className="flex flex-col gap-4" aria-label="Contribution">
          {insights.empty ? (
            <EmptyState title={EMPTY_PROJECT} className="rounded-xl border bg-card py-10" />
          ) : seeAll ? (
            <>
              <div className="hidden md:block">
                <ContributionTable rows={insights.rows} former={insights.former} />
              </div>
              <div className="md:hidden">
                <ContributionCards rows={insights.rows} former={insights.former} />
              </div>
            </>
          ) : mine ? (
            <div className="max-w-xl">
              <ContributionCard row={mine} />
            </div>
          ) : null}

          {!insights.empty && insights.workload.length ? (
            <div className="flex flex-col gap-3 pt-2" data-print={seeAll ? undefined : "hide"}>
              <h3 className="text-lead font-semibold">Workload (open tasks)</h3>
              <WorkloadChart bars={insights.workload} />
            </div>
          ) : null}
        </section>
      ) : null}

      {peer ? (
        <PeerSection
          projectId={id}
          role={ctx.role}
          data={peer}
          nowMs={now.getTime()}
          defaultTitle={defaultRoundTitle(now)}
          openNew={sp.new === "round"}
        />
      ) : null}
    </div>
  )
}

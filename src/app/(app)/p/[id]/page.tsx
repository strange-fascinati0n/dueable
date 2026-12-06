import { ChevronRight, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { DownloadPdfButton } from "@/components/download-pdf"
import { PrintHeader } from "@/components/print-header"
import { ShareLinkButton } from "@/components/share-link"
import { Button } from "@/components/ui/button"
import { CardBoundary } from "@/features/home/components/card-boundary"
import {
  AttentionCard,
  ComingUpCard,
  RateBanner,
  RingCard,
  StatsRow,
  WeeklyCard,
  WorkloadCard,
} from "@/features/home/components/cards"
import {
  ChartSkeleton,
  ListSkeleton,
  RingSkeleton,
  StatSkeleton,
} from "@/features/home/components/dash-card"
import { HealthCard } from "@/features/home/components/health-card"
import { HomeMoreMenu } from "@/features/home/components/home-more-menu"
import { HomeViews } from "@/features/home/components/home-views"
import { MemberTableCard } from "@/features/home/components/member-table-card"
import { EarlyWarningsCard } from "@/features/home/components/warnings-card"
import { recentActivity } from "@/features/home/queries"
import { GenerateReportButton } from "@/features/reports/components/generate-report-button"
import { activityText } from "@/features/home/service"
import { formatDateTime, formatRelative } from "@/lib/format"
import { appUrl } from "@/server/app-url"
import { can } from "@/server/permissions"
import { requireProjectRole } from "@/server/project-access"

export const metadata: Metadata = { title: "Home" }

// Grid placement. DOM order = phone order (stats, attention, ring, chart, coming up, workload);
// md: 2 columns with the chart full width; xl: 3 columns as in the desktop sketch.
const AT = {
  stats: "md:col-span-2 xl:col-span-3",
  attention: "md:col-start-2 md:row-start-3 xl:col-start-2 xl:row-start-3",
  ring: "md:col-start-1 md:row-start-3 xl:col-start-3 xl:row-start-2",
  chart: "md:col-span-2 md:row-start-2 xl:col-span-2 xl:col-start-1 xl:row-start-2",
  coming: "md:col-start-2 md:row-start-4 xl:col-start-3 xl:row-start-3",
  workload: "md:col-start-1 md:row-start-4 xl:col-start-1 xl:row-start-3",
}

export default async function ProjectHome({ params }: PageProps<"/p/[id]">) {
  const { id } = await params
  const ctx = await requireProjectRole(id)
  const readOnly = Boolean(ctx.project.archivedAt)
  const nowMs = new Date().getTime()
  const card = { ctx, nowMs, className: "h-full" }
  const leader = ctx.role === "leader" && !readOnly
  const canInvite = leader && ctx.project.inviteEnabled && !ctx.project.isDemo
  const activity = recentActivity(id, { id: ctx.user.id, role: ctx.role })
  // Leaders/Advisers get the Cards / Table switch (the Table shows everyone's numbers).
  const seeAll = can(ctx.role, "insights.viewAll")

  const grid = (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-home-grid>
      <Slot at={AT.stats} fallback={<StatsSkeleton />}>
        <StatsRow {...card} />
      </Slot>
      <Slot at={AT.attention} fallback={<ListSkeleton className="h-full" />}>
        <AttentionCard {...card} />
      </Slot>
      <Slot at={AT.ring} fallback={<RingSkeleton className="h-full" />}>
        <RingCard {...card} />
      </Slot>
      <Slot at={AT.chart} fallback={<ChartSkeleton className="h-full" />}>
        <WeeklyCard {...card} />
      </Slot>
      <Slot at={AT.coming} fallback={<ListSkeleton className="h-full" />}>
        <ComingUpCard {...card} />
      </Slot>
      <Slot at={AT.workload} fallback={<ListSkeleton className="h-full" rows={5} />}>
        <WorkloadCard {...card} />
      </Slot>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 md:gap-6" data-home>
      <PrintHeader
        title={ctx.project.name}
        line={`Home · As of ${formatDateTime(new Date(nowMs))}`}
      />
      <div className="flex items-center gap-2" data-print="hide">
        <h1 className="min-w-0 flex-1 truncate text-display" title={ctx.project.name}>
          {ctx.project.name}
        </h1>
        {leader && can(ctx.role, "task.create") ? (
          <Button asChild className="size-9 px-0 sm:w-auto sm:px-3 pointer-coarse:size-11">
            <Link href={`/p/${id}/tasks?new=1`} aria-label="New task">
              <Plus className="size-4" aria-hidden />
              <span className="hidden sm:inline">New task</span>
            </Link>
          </Button>
        ) : null}
        {leader && can(ctx.role, "report.manage") && can(ctx.role, "copilot.reportDraft") ? (
          <GenerateReportButton projectId={id} compact />
        ) : null}
        {canInvite ? (
          <ShareLinkButton
            url={`${appUrl()}/join/${ctx.project.inviteCode}`}
            title={`Join ${ctx.project.name} on Dueable`}
            compact={{ label: "Invite" }}
          />
        ) : null}
        <DownloadPdfButton className="hidden sm:inline-flex" />
        <HomeMoreMenu />
      </div>

      <Suspense fallback={null}>
        <CardBoundary>
          <RateBanner {...card} />
        </CardBoundary>
      </Suspense>

      {/* First card for every role (outside the grid so the grid's placement is unchanged). */}
      <CardBoundary>
        <Suspense fallback={<ListSkeleton rows={2} />}>
          <EarlyWarningsCard {...card} className={undefined} />
        </Suspense>
      </CardBoundary>

      <CardBoundary>
        <Suspense fallback={<ListSkeleton rows={2} />}>
          <HealthCard {...card} className={undefined} />
        </Suspense>
      </CardBoundary>

      {seeAll ? (
        <HomeViews
          userId={ctx.user.id}
          cards={grid}
          table={
            <CardBoundary>
              <Suspense fallback={<ListSkeleton rows={5} />}>
                <MemberTableCard {...card} className={undefined} />
              </Suspense>
            </CardBoundary>
          }
        />
      ) : (
        grid
      )}

      <Suspense fallback={null}>
        <RecentActivity entries={activity} nowMs={nowMs} />
      </Suspense>
    </div>
  )
}

/** One grid cell: its own loading skeleton and its own error box (the other cards still render). */
function Slot({
  at,
  fallback,
  children,
}: {
  at: string
  fallback: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className={`min-w-0 ${at}`}>
      <CardBoundary className="h-full">
        <Suspense fallback={fallback}>{children}</Suspense>
      </CardBoundary>
    </div>
  )
}

function StatsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <StatSkeleton key={i} />
      ))}
    </div>
  )
}

/** Folded at the bottom, unchanged. */
async function RecentActivity({
  entries,
  nowMs,
}: {
  entries: ReturnType<typeof recentActivity>
  nowMs: number
}) {
  const activity = await entries
  const now = new Date(nowMs)
  return (
    <details className="group rounded-xl border bg-card shadow-card" data-print-open>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
        Recent activity
        <span className="tabular font-normal text-muted-foreground">· {activity.length}</span>
      </summary>
      {activity.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">No activity yet.</p>
      ) : (
        <div className="divide-y border-t">
          {activity.map((a) => (
            <p key={a.id} className="flex flex-wrap gap-x-2 px-4 py-2.5 text-sm">
              <span className="min-w-0 break-words">{activityText(a)}</span>
              <span className="text-muted-foreground">· {formatRelative(a.createdAt, now)}</span>
            </p>
          ))}
        </div>
      )}
    </details>
  )
}

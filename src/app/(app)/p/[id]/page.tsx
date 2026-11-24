import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Info,
  ChevronRight,
  ClipboardCheck,
  ListTodo,
  RotateCcw,
  Send,
  Star,
} from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { ShareLinkButton } from "@/components/share-link"
import { AREA_ICON } from "@/components/shell/area-icons"
import { type Area, AREA_LABEL, areaHref } from "@/components/shell/nav-model"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { chatUnreadCount, lastChatMessage } from "@/features/chat/queries"
import { BriefLoader } from "@/features/copilot/components/brief-loader"
import { toRiskInputs } from "@/features/copilot/queries"
import { homeRiskLine, memberLoadLine } from "@/features/copilot/risk"
import { riskPanel } from "@/features/copilot/view"
import { homeTasks, recentActivity, reviewQueue } from "@/features/home/queries"
import {
  activityText,
  attentionItems,
  calendarCard,
  chatCard,
  type HomeCard,
  insightsCard,
  teamCard,
  upcoming,
  workCard,
} from "@/features/home/service"
import { projectInsights } from "@/features/insights/queries"
import { nextMeeting } from "@/features/meetings/queries"
import { homeRatePrompt, peerSection } from "@/features/peer-review/queries"
import { rateAttention } from "@/features/peer-review/service"
import { listMembers } from "@/features/projects/queries"
import { progressPercent } from "@/features/projects/service"
import { listDeliverables } from "@/features/submissions/queries"
import { listPhases } from "@/features/timeline/queries"
import { addDays, formatRelative, manilaMidnight, manilaToday } from "@/lib/format"
import { cn } from "@/lib/utils"
import { appUrl } from "@/server/app-url"
import { can } from "@/server/permissions"
import { requireProjectRole } from "@/server/project-access"

export const metadata: Metadata = { title: "Home" }

const KIND_ICON = {
  task: ListTodo,
  review_task: ClipboardCheck,
  review_submission: ClipboardCheck,
  submit: Send,
  revise: RotateCcw,
  rate: Star,
}

/** One area's summary: 2–4 facts (or an empty line), an optional first step, "Open <Area>". */
function AreaCard({
  projectId,
  area,
  data,
  readOnly,
  share,
}: {
  projectId: string
  area: Area
  data: HomeCard
  readOnly: boolean
  /** Team: the first step is a share/copy of the invite link. */
  share?: { title: string }
}) {
  const Icon = AREA_ICON[area]
  const action = readOnly ? null : data.action
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4 shadow-card">
      <h2 className="flex items-center gap-2 text-lead font-semibold">
        <Icon className="size-5 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        {AREA_LABEL[area]}
      </h2>
      {data.empty ? (
        <p className="text-sm text-muted-foreground">{data.empty}</p>
      ) : (
        <ul className="flex min-w-0 flex-col gap-1 text-sm">
          {data.lines.map((l) => (
            <li key={l} className="truncate" title={l}>
              {l}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {action ? (
          share ? (
            <ShareLinkButton url={action.href} title={share.title} />
          ) : (
            <Button asChild size="sm">
              <Link href={action.href}>{action.label}</Link>
            </Button>
          )
        ) : null}
        <Link
          href={areaHref(projectId, area)}
          className="ml-auto inline-flex min-h-11 items-center gap-0.5 text-sm text-primary underline-offset-4 hover:underline md:min-h-0"
        >
          Open {AREA_LABEL[area]}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </Card>
  )
}

export default async function ProjectHome({ params }: PageProps<"/p/[id]">) {
  const { id } = await params
  const ctx = await requireProjectRole(id)
  const viewer = { id: ctx.user.id, role: ctx.role }
  const member = ctx.role === "member"
  const readOnly = Boolean(ctx.project.archivedAt)
  const now = new Date()
  const today = manilaToday(now)
  const [
    tasks,
    reviews,
    deliverables,
    activity,
    ratePrompt,
    meetingNext,
    phases,
    insights,
    peer,
    unread,
    chat,
    members,
  ] = await Promise.all([
    homeTasks(id),
    member ? Promise.resolve([]) : reviewQueue(id),
    listDeliverables(id, viewer),
    recentActivity(id, viewer),
    ctx.role === "adviser" || readOnly ? Promise.resolve(null) : homeRatePrompt(id, ctx.user.id),
    nextMeeting(id, now, manilaMidnight(addDays(today, 14))),
    listPhases(id),
    // Members get only their own row (other people's numbers never leave the server for them).
    projectInsights(id, { id: ctx.user.id, seeAll: can(ctx.role, "insights.viewAll") }, "30d", now),
    member ? Promise.resolve(null) : peerSection(id, viewer, readOnly),
    chatUnreadCount(ctx.user.id, id),
    lastChatMessage(id),
    listMembers(id, ctx.role),
  ])

  const mine = deliverables
    .filter((d) => d.assignedToMe && d.myStatus)
    .map((d) => ({ id: d.id, title: d.title, dueAt: d.dueAt, status: d.myStatus! }))
  const attention = attentionItems({
    role: ctx.role,
    viewerId: ctx.user.id,
    projectId: id,
    tasks,
    reviews,
    mine,
    today,
    now,
    rate: rateAttention({
      role: ctx.role,
      archived: readOnly,
      round: ratePrompt?.round ?? null,
      mine: ratePrompt?.mine ?? null,
    }),
  })
  // Delay risks (Leader/Adviser) and the Member's own load line (code only).
  const risks = can(ctx.role, "copilot.risks.view")
    ? await riskPanel(ctx, toRiskInputs({ tasks, deliverables, phases, rows: insights.rows }), now)
    : null
  const loadLine = member ? memberLoadLine(ctx.user.id, tasks, today) : null
  const relevant = member ? deliverables.filter((d) => d.assignedToMe) : deliverables
  const done = tasks.filter((t) => t.status === "done").length
  const phase = phases.find((p) => p.startDate <= today && p.endDate >= today) ?? null

  const cards: { area: Area; data: HomeCard; share?: { title: string } }[] = [
    {
      area: "work",
      data: workCard({
        role: ctx.role,
        viewerId: ctx.user.id,
        projectId: id,
        tasks,
        reviews,
        deliverables: relevant,
        today,
        now,
        canCreateTask: can(ctx.role, "task.create") && !readOnly,
      }),
    },
    {
      area: "calendar",
      data: calendarCard({
        groups: upcoming(tasks, relevant, today, now, ctx.role, ctx.user.id),
        meeting: meetingNext,
        phase,
        today,
        now,
      }),
    },
    { area: "chat", data: chatCard({ unread, last: chat.last, names: chat.names }) },
    {
      area: "insights",
      data: insightsCard({
        role: ctx.role,
        empty: insights.empty,
        rows: insights.rows,
        percentDone: member ? null : progressPercent(done, tasks.length),
        peerOpen: member ? (ratePrompt?.mine ?? null) : (peer?.open?.progress ?? null),
      }),
    },
    {
      area: "team",
      data: teamCard({
        role: ctx.role,
        members,
        inviteEnabled: ctx.project.inviteEnabled,
        demo: ctx.project.isDemo,
        writable: !readOnly,
        inviteUrl: `${appUrl()}/join/${ctx.project.inviteCode}`,
      }),
      share: { title: `Join ${ctx.project.name} on Dueable` },
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <h1 className="truncate text-display" title={ctx.project.name}>
        {ctx.project.name}
      </h1>

      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-lead font-semibold">Needs your attention</h2>
        {risks?.needsBrief ? <BriefLoader projectId={id} /> : null}
        {loadLine ? (
          <Card className="flex flex-row items-start gap-3 p-4 text-sm shadow-card">
            <Info className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 break-words">{loadLine}</span>
          </Card>
        ) : null}
        {risks && risks.rows.length > 0 ? (
          <Card className="flex flex-row items-center gap-3 p-0 px-4 py-3 shadow-card">
            <Gauge className="size-5 shrink-0 text-danger" strokeWidth={1.5} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">
                Delay risks · {homeRiskLine(risks.rows.length)}
              </span>
              <span
                className="line-clamp-2 text-xs text-muted-foreground"
                title={risks.rows[0].text}
              >
                {risks.rows[0].text}
              </span>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href={`/p/${id}/insights#delay-risks`}>Open</Link>
            </Button>
          </Card>
        ) : null}
        {attention.length === 0 ? (
          <Card className="flex flex-row items-center gap-3 p-4 text-muted-foreground shadow-card">
            <CheckCircle2 className="size-5 text-success" aria-hidden /> You&apos;re all caught up.
          </Card>
        ) : (
          <Card className="divide-y p-0 shadow-card">
            {attention.map((a) => {
              const Icon = a.overdue ? AlertTriangle : KIND_ICON[a.kind]
              return (
                <div key={a.key} className="flex items-center gap-3 px-4 py-3">
                  <Icon
                    className={cn(
                      "size-5 shrink-0",
                      a.overdue ? "text-danger" : "text-muted-foreground",
                    )}
                    strokeWidth={1.5}
                    aria-hidden
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium" title={a.title}>
                      {a.title}
                    </span>
                    <span
                      className={cn(
                        "truncate text-xs",
                        a.overdue ? "text-danger" : "text-muted-foreground",
                      )}
                    >
                      {a.context}
                    </span>
                  </div>
                  {readOnly && a.action !== "Open" ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={a.href}>Open</Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant={a.action === "Open" ? "outline" : "default"}>
                      <Link href={a.href}>{a.action}</Link>
                    </Button>
                  )}
                </div>
              )
            })}
          </Card>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => (
          <AreaCard
            key={c.area}
            projectId={id}
            area={c.area}
            data={c.data}
            readOnly={readOnly}
            share={c.area === "team" ? c.share : undefined}
          />
        ))}
      </div>

      <details className="group rounded-xl border bg-card shadow-card">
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
    </div>
  )
}

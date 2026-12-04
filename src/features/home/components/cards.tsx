// Home dashboard cards: each is its own async server component (the page wraps each in Suspense and
// an error boundary). Who may see what is decided here, on the server: Members get only their own
// numbers (plus project task-status counts, which Work already shows them).
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  Gauge,
  Info,
  ListTodo,
  MessageCircle,
  PieChart,
  Send,
  Star,
  Users,
  Video,
} from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { chatUnreadCount } from "@/features/chat/queries"
import { BriefLoader } from "@/features/copilot/components/brief-loader"
import { toRiskInputs } from "@/features/copilot/queries"
import { homeRiskLine, memberLoadLine } from "@/features/copilot/risk"
import { riskPanel } from "@/features/copilot/view"
import { proposalsToAnswer } from "@/features/meetings/proposals"
import { nextMeeting } from "@/features/meetings/queries"
import { rateAttention } from "@/features/peer-review/service"
import { WorkloadChart } from "@/features/insights/components/workload-chart"
import { addDays, formatShortDate, manilaMidnight, manilaToday } from "@/lib/format"
import { can } from "@/server/permissions"
import type { ProjectContext } from "@/server/project-access"
import {
  chartSummary,
  comingUp,
  firstActivity,
  myDeliverablesStat,
  onTimePercent,
  onTimeStat,
  openStat,
  overdueStat,
  reviewStat,
  scopeTasks,
  type Series,
  splitAttention,
  statusCounts,
  submissionSeries,
  taskSeries,
  topWorkload,
  weekBuckets,
} from "../dashboard"
import {
  dashDeliverables,
  dashInsights,
  dashPhases,
  dashProposals,
  dashRatePrompt,
  dashReviews,
  dashTasks,
} from "../queries"
import { ALL_CAUGHT_UP, attentionItems, NOTHING_THIS_WEEK, upcoming } from "../service"
import { AttentionList } from "./attention-list"
import { CardEmpty, DashCard } from "./dash-card"
import { StatCard } from "./stat-card"
import { StatusRing } from "./status-ring"
import { type ChartSeries, WeeklyChart } from "./weekly-chart"

export type CardProps = { ctx: ProjectContext; nowMs: number; className?: string }

function view({ ctx, nowMs }: CardProps) {
  const now = new Date(nowMs)
  return {
    id: ctx.project.id,
    base: `/p/${ctx.project.id}`,
    me: ctx.user.id,
    role: ctx.role,
    member: ctx.role === "member",
    seeAll: can(ctx.role, "insights.viewAll"),
    readOnly: Boolean(ctx.project.archivedAt),
    now,
    today: manilaToday(now),
  }
}

/** Logs IDs only (never names or titles), then lets the card's error boundary show the retry. */
async function guarded<T>(card: string, projectId: string, load: () => Promise<T>): Promise<T> {
  try {
    return await load()
  } catch (e) {
    console.error("[home] card failed", { projectId, card })
    throw e
  }
}

// --- Stats --------------------------------------------------------------------------------

export async function StatsRow(props: CardProps) {
  const v = view(props)
  const { tasks, third } = await guarded("stats", v.id, async () => {
    const [all, third] = await Promise.all([
      dashTasks(v.id),
      v.member
        ? dashDeliverables(v.id, v.me, v.role).then((ds) =>
            myDeliverablesStat(
              ds
                .filter((d) => d.assignedToMe && d.myStatus)
                .map((d) => ({ dueAt: d.dueAt, status: d.myStatus! })),
              v.now,
            ),
          )
        : dashReviews(v.id).then((r) => reviewStat(r, v.now)),
    ])
    return { tasks: scopeTasks(all, { id: v.me, seeAll: !v.member }), third }
  })
  const tasksHref = v.member ? `${v.base}/tasks?assignee=me` : `${v.base}/tasks`
  return (
    <div className={props.className}>
      <h2 className="sr-only">{v.member ? "Your numbers" : "Project numbers"}</h2>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          icon={ListTodo}
          label="Open tasks"
          stat={openStat(tasks, v.now)}
          href={tasksHref}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue"
          stat={overdueStat(tasks, v.now)}
          href={tasksHref}
        />
        <StatCard
          icon={v.member ? Send : ClipboardCheck}
          label={v.member ? "My deliverables" : "To review"}
          stat={third}
          href={`${v.base}/submissions`}
        />
        <StatCard
          icon={Gauge}
          label="On time"
          stat={onTimeStat(tasks, v.now)}
          href={`${v.base}/insights`}
        />
      </div>
    </div>
  )
}

// --- Rate banner --------------------------------------------------------------------------

export async function RateBanner(props: CardProps) {
  const v = view(props)
  if (v.role === "adviser" || v.readOnly) return null
  const prompt = await guarded("rate", v.id, () => dashRatePrompt(v.id, v.me))
  const rate = rateAttention({
    role: v.role,
    archived: v.readOnly,
    round: prompt?.round ?? null,
    mine: prompt?.mine ?? null,
  })
  if (!rate) return null
  return (
    <Card className="flex flex-row items-center gap-3 bg-primary/10 px-4 py-2.5 shadow-card">
      <Star className="size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-medium">{rate.title}</span>
        <span className="text-muted-foreground"> · {rate.context}</span>
      </p>
      <Button asChild>
        <Link href={`${v.base}/insights/rate`}>Rate</Link>
      </Button>
    </Card>
  )
}

// --- Attention ----------------------------------------------------------------------------

export async function AttentionCard(props: CardProps) {
  const v = view(props)
  const ctx = props.ctx
  const data = await guarded("attention", v.id, async () => {
    const [tasks, reviews, deliverables, prompt, proposals] = await Promise.all([
      dashTasks(v.id),
      v.member ? Promise.resolve([]) : dashReviews(v.id),
      dashDeliverables(v.id, v.me, v.role),
      v.role === "adviser" || v.readOnly ? Promise.resolve(null) : dashRatePrompt(v.id, v.me),
      v.readOnly || !can(v.role, "meeting.respond") ? Promise.resolve([]) : dashProposals(v.id),
    ])
    const mine = deliverables
      .filter((d) => d.assignedToMe && d.myStatus)
      .map((d) => ({ id: d.id, title: d.title, dueAt: d.dueAt, status: d.myStatus! }))
    const items = attentionItems({
      role: v.role,
      viewerId: v.me,
      projectId: v.id,
      tasks,
      reviews,
      mine,
      today: v.today,
      now: v.now,
      rate: rateAttention({
        role: v.role,
        archived: v.readOnly,
        round: prompt?.round ?? null,
        mine: prompt?.mine ?? null,
      }),
      proposals: proposalsToAnswer(
        proposals,
        proposals.flatMap((p) => p.answers),
        v.me,
        v.now,
      ),
    })
    // Delay risks: Leaders/Advisers only (whole-project rows); the Member's own load line instead.
    const risks = can(v.role, "copilot.risks.view")
      ? await (async () => {
          const [phases, insights] = await Promise.all([
            dashPhases(v.id),
            dashInsights(v.id, v.me, true, props.nowMs),
          ])
          return riskPanel(
            ctx,
            toRiskInputs({ tasks, deliverables, phases, rows: insights.rows }),
            v.now,
          )
        })()
      : null
    const loadLine = v.member ? memberLoadLine(v.me, tasks, v.today) : null
    return { split: splitAttention(items), risks, loadLine }
  })
  const { split, risks, loadLine } = data
  const riskRow = risks && risks.rows.length > 0 ? risks.rows[0] : null
  const nothing = split.total === 0 && !riskRow
  return (
    <DashCard icon={Bell} title="Needs your attention" className={props.className}>
      {risks?.needsBrief ? <BriefLoader projectId={v.id} /> : null}
      <div className="flex flex-col gap-1">
        {loadLine ? (
          <p className="flex items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 break-words">{loadLine}</span>
          </p>
        ) : null}
        {riskRow && risks ? (
          <div className="flex items-center gap-3 border-b py-2.5">
            <Gauge className="size-5 shrink-0 text-danger" strokeWidth={1.5} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              <span
                className="truncate font-medium"
                title={`Delay risks · ${homeRiskLine(risks.rows.length)}`}
              >
                Delay risks · {homeRiskLine(risks.rows.length)}
              </span>
              <span className="line-clamp-2 text-xs text-muted-foreground" title={riskRow.text}>
                {riskRow.text}
              </span>
            </div>
            <Button asChild variant="outline">
              <Link href={`${v.base}/insights#delay-risks`}>Open</Link>
            </Button>
          </div>
        ) : null}
        {nothing ? (
          <p className="flex items-center gap-2 py-4 text-muted-foreground">
            <CheckCircle2 className="size-5 text-success" aria-hidden /> {ALL_CAUGHT_UP}
          </p>
        ) : (
          <AttentionList
            shown={split.shown}
            rest={split.rest}
            total={split.total}
            readOnly={v.readOnly}
          />
        )}
      </div>
    </DashCard>
  )
}

// --- Progress ring ------------------------------------------------------------------------

export async function RingCard(props: CardProps) {
  const v = view(props)
  // Whole project for every role: Members already see every task's status in Work.
  const tasks = await guarded("ring", v.id, () => dashTasks(v.id))
  const counts = statusCounts(tasks, v.today)
  return (
    <DashCard icon={PieChart} title="Progress" className={props.className}>
      {counts.total === 0 ? (
        <CardEmpty>
          {v.role === "leader" && !v.readOnly
            ? "No tasks yet. Use New task to add the first one."
            : "No tasks yet."}
        </CardEmpty>
      ) : (
        <div className="flex flex-1 items-center justify-center">
          <StatusRing counts={counts} />
        </div>
      )}
    </DashCard>
  )
}

// --- Weekly chart -------------------------------------------------------------------------

export async function WeeklyCard(props: CardProps) {
  const v = view(props)
  const viewer = { id: v.me, seeAll: !v.member }
  const { tasks, data } = await guarded("weekly", v.id, async () => {
    const [tasks, insights] = await Promise.all([
      dashTasks(v.id),
      dashInsights(v.id, v.me, v.seeAll, props.nowMs),
    ])
    return { tasks, data: insights.data }
  })
  const weeks = weekBuckets(v.now, firstActivity(props.ctx.project.createdAt, tasks))
  const toChart = (s: Series, kind: "tasks" | "submissions"): ChartSeries => ({
    empty: s.empty,
    summary: chartSummary(s, kind),
    points: s.points.map((p) => ({
      label: p.label,
      weekOf: formatShortDate(p.startDay, v.now),
      due: p.due,
      done: p.done,
    })),
  })
  // Only these numbers reach the browser; the raw rows stay here.
  const series = {
    tasks: toChart(taskSeries(scopeTasks(tasks, viewer), weeks), "tasks"),
    submissions: toChart(
      submissionSeries(data.deliverables, data.submissions, weeks, viewer),
      "submissions",
    ),
  }
  return <WeeklyChart series={series} own={v.member} className={props.className} />
}

// --- Workload -----------------------------------------------------------------------------

export async function WorkloadCard(props: CardProps) {
  const v = view(props)
  const insights = await guarded("workload", v.id, () =>
    dashInsights(v.id, v.me, v.seeAll, props.nowMs),
  )
  const bars = topWorkload(insights.workload)
  const onTime = Object.fromEntries(insights.rows.map((r) => [r.userId, onTimePercent(r.c)]))
  const empty = bars.every((b) => b.total === 0)
  return (
    <DashCard
      icon={Users}
      title={v.member ? "Your workload" : "Team workload"}
      className={props.className}
      footer={v.member ? undefined : { label: "See all in Insights", href: `${v.base}/insights` }}
    >
      {empty ? (
        <CardEmpty>No open tasks yet.</CardEmpty>
      ) : (
        <WorkloadChart bars={bars} onTime={onTime} />
      )}
    </DashCard>
  )
}

// --- Coming up ----------------------------------------------------------------------------

export async function ComingUpCard(props: CardProps) {
  const v = view(props)
  const { groups, phase, unread } = await guarded("coming", v.id, async () => {
    const [tasks, deliverables, phases, meeting, unread] = await Promise.all([
      dashTasks(v.id),
      dashDeliverables(v.id, v.me, v.role),
      dashPhases(v.id),
      nextMeeting(v.id, v.now, manilaMidnight(addDays(v.today, 7))),
      chatUnreadCount(v.me, v.id),
    ])
    const relevant = v.member ? deliverables.filter((d) => d.assignedToMe) : deliverables
    const groups = comingUp({
      groups: upcoming(tasks, relevant, v.today, v.now, v.role, v.me),
      meeting,
      today: v.today,
      now: v.now,
    })
    const phase = phases.find((p) => p.startDate <= v.today && p.endDate >= v.today) ?? null
    return { groups, phase, unread }
  })
  return (
    <DashCard
      icon={CalendarClock}
      title="Coming up"
      subtitle="next 7 days"
      className={props.className}
    >
      <div className="flex flex-col gap-3">
        {phase ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Flag className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate" title={phase.name}>
              Phase: {phase.name} · until {formatShortDate(phase.endDate, v.now)}
            </span>
          </p>
        ) : null}
        {groups.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">{NOTHING_THIS_WEEK}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {groups.map((g) => (
              <li key={g.day} className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">{g.label}</span>
                <ul className="flex flex-col gap-0.5">
                  {g.entries.map((e) => {
                    const href =
                      e.kind === "task"
                        ? `${v.base}/tasks?task=${e.number}`
                        : e.kind === "deliverable"
                          ? `${v.base}/submissions/${e.id}`
                          : `${v.base}/meetings/${e.id}`
                    const Icon =
                      e.kind === "task" ? ListTodo : e.kind === "deliverable" ? Send : Video
                    const text = e.kind === "task" ? `#${e.number} ${e.title}` : e.title
                    return (
                      <li key={e.key}>
                        <Link
                          href={href}
                          className="-mx-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-muted md:min-h-9"
                        >
                          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="min-w-0 flex-1 truncate" title={text}>
                            {text}
                          </span>
                          {e.kind === "meeting" ? (
                            <span className="shrink-0 text-xs text-muted-foreground">{e.time}</span>
                          ) : e.kind === "deliverable" ? (
                            <span className="shrink-0 text-xs text-muted-foreground">
                              Deliverable
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 border-t pt-3 text-sm">
          <MessageCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="min-w-0 flex-1">
            {unread > 0 ? `${unread.toLocaleString("en-US")} unread` : "No new messages"}
          </span>
          <Button asChild variant="outline">
            <Link href={`${v.base}/chat`}>Open Chat</Link>
          </Button>
        </div>
      </div>
    </DashCard>
  )
}

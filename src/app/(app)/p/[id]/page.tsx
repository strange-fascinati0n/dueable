import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  ListTodo,
  MapPin,
  RotateCcw,
  Send,
  Star,
  Video,
} from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ProgressRing } from "@/features/home/components/progress-ring"
import { homeTasks, recentActivity, reviewQueue } from "@/features/home/queries"
import { activityText, attentionItems, dueThisWeek, upcoming } from "@/features/home/service"
import { progressPercent } from "@/features/projects/service"
import { homeRatePrompt } from "@/features/peer-review/queries"
import { rateAttention } from "@/features/peer-review/service"
import { nextMeeting } from "@/features/meetings/queries"
import { meetingShortWhen } from "@/features/meetings/service"
import { listDeliverables } from "@/features/submissions/queries"
import {
  addDays,
  formatRelative,
  formatShortDateTime,
  manilaMidnight,
  manilaToday,
  manilaWeekRange,
} from "@/lib/format"
import { cn } from "@/lib/utils"
import { requireProjectRole } from "@/server/project-access"

export const metadata: Metadata = { title: "Home" }

function Stat({
  label,
  children,
  action,
}: {
  label: string
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-2 p-4 shadow-card">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
      {action}
    </Card>
  )
}

const KIND_ICON = {
  task: ListTodo,
  review_task: ClipboardCheck,
  review_submission: ClipboardCheck,
  submit: Send,
  revise: RotateCcw,
  rate: Star,
}

export default async function ProjectHome({ params }: PageProps<"/p/[id]">) {
  const { id } = await params
  const ctx = await requireProjectRole(id)
  const viewer = { id: ctx.user.id, role: ctx.role }
  const readOnly = Boolean(ctx.project.archivedAt)
  const now = new Date()
  const today = manilaToday(now)
  const [tasks, reviews, deliverables, activity, ratePrompt, meetingNext] = await Promise.all([
    homeTasks(id),
    ctx.role === "member" ? Promise.resolve([]) : reviewQueue(id),
    listDeliverables(id, viewer),
    recentActivity(id, viewer),
    ctx.role === "adviser" || readOnly ? Promise.resolve(null) : homeRatePrompt(id, ctx.user.id),
    nextMeeting(id, now, manilaMidnight(addDays(today, 14))),
  ])

  const total = tasks.length
  const done = tasks.filter((t) => t.status === "done").length
  const progress = progressPercent(done, total)
  const week = dueThisWeek(tasks, manilaWeekRange(now), ctx.role, ctx.user.id)
  const mine = deliverables
    .filter((d) => d.assignedToMe && d.myStatus)
    .map((d) => ({ id: d.id, title: d.title, dueAt: d.dueAt, status: d.myStatus! }))
  const waiting = mine.filter((d) => d.status === "submitted").length
  const relevant = ctx.role === "member" ? deliverables.filter((d) => d.assignedToMe) : deliverables
  const next = relevant
    .filter((d) => d.dueAt >= now)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())[0]
  const nextMine = next ? mine.find((m) => m.id === next.id) : undefined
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
  const upcomingGroups = upcoming(tasks, relevant, today, now, ctx.role, ctx.user.id)
  const base = `/p/${id}`

  return (
    <div className="flex flex-col gap-6">
      <h1 className="truncate text-display" title={ctx.project.name}>
        {ctx.project.name}
      </h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Overall progress">
          <div className="flex items-center gap-3">
            <ProgressRing value={progress} />
            <div className="flex min-w-0 flex-col">
              <span className="tabular text-title font-semibold">
                {progress === null ? "—" : `${progress}%`}
              </span>
              <span className="text-xs text-muted-foreground">
                {progress === null ? "No tasks yet" : `${done} of ${total} tasks done`}
              </span>
            </div>
          </div>
        </Stat>
        <Stat label="Due this week">
          <span className="tabular text-display font-semibold">{week}</span>
          <span className="text-xs text-muted-foreground">{week === 1 ? "task" : "tasks"}</span>
        </Stat>
        <Stat
          label={ctx.role === "member" ? "Waiting for review" : "Pending reviews"}
          action={
            ctx.role !== "member" && reviews.length > 0 && !readOnly ? (
              <Button asChild size="sm" variant="outline" className="self-start">
                <Link href={`${base}/submissions`}>Review</Link>
              </Button>
            ) : null
          }
        >
          <span className="tabular text-display font-semibold">
            {ctx.role === "member" ? waiting : reviews.length}
          </span>
          <span className="text-xs text-muted-foreground">
            {ctx.role === "member" ? "your submissions" : "submissions"}
          </span>
        </Stat>
        <Stat
          label="Next deadline"
          action={
            next &&
            nextMine &&
            (nextMine.status === "not_submitted" || nextMine.status === "overdue") &&
            !readOnly ? (
              <Button asChild size="sm" className="self-start">
                <Link href={`${base}/submissions/${next.id}`}>Submit</Link>
              </Button>
            ) : null
          }
        >
          {next ? (
            <>
              <Link
                href={`${base}/submissions/${next.id}`}
                className="line-clamp-2 font-semibold break-words hover:underline"
                title={next.title}
              >
                {next.title}
              </Link>
              <span className="text-xs text-muted-foreground">
                {formatShortDateTime(next.dueAt, now)}
              </span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">No upcoming deadlines</span>
          )}
        </Stat>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="flex min-w-0 flex-col gap-3">
          <h2 className="text-lead font-semibold">Needs your attention</h2>
          {attention.length === 0 ? (
            <Card className="flex flex-row items-center gap-3 p-4 text-muted-foreground shadow-card">
              <CheckCircle2 className="size-5 text-success" aria-hidden /> You&apos;re all caught
              up.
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
                      <Button
                        asChild
                        size="sm"
                        variant={a.action === "Open" ? "outline" : "default"}
                      >
                        <Link href={a.href}>{a.action}</Link>
                      </Button>
                    )}
                  </div>
                )
              })}
            </Card>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lead font-semibold">Upcoming</h2>
            <Link
              href={`${base}/calendar`}
              className="inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline md:min-h-0"
            >
              Open calendar
            </Link>
          </div>
          <Card className="flex flex-col gap-4 p-4 shadow-card">
            {meetingNext ? (
              <Link
                href={`${base}/meetings/${meetingNext.id}`}
                className="flex min-w-0 items-center gap-2 text-sm hover:underline"
              >
                {meetingNext.meetingUrl ? (
                  <Video className="size-4 shrink-0 text-primary" aria-hidden />
                ) : (
                  <MapPin className="size-4 shrink-0 text-primary" aria-hidden />
                )}
                <span className="truncate" title={meetingNext.title}>
                  {meetingNext.title}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  ·{" "}
                  {meetingNext.startsAt <= now
                    ? "Happening now"
                    : meetingShortWhen(meetingNext.startsAt, now)}
                </span>
              </Link>
            ) : null}
            {upcomingGroups.length === 0 && !meetingNext ? (
              <p className="text-sm text-muted-foreground">Nothing in the next 2 weeks.</p>
            ) : null}
            {upcomingGroups.map((g) => (
              <div key={g.day} className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">{g.label}</span>
                {g.entries.map((e) =>
                  e.kind === "deliverable" ? (
                    <Link
                      key={`d-${e.id}`}
                      href={`${base}/submissions/${e.id}`}
                      className="flex min-w-0 items-center gap-2 text-sm hover:underline"
                    >
                      <Flag className="size-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate" title={e.title}>
                        {e.title}
                      </span>
                    </Link>
                  ) : (
                    <Link
                      key={`t-${e.id}`}
                      href={`${base}/tasks?task=${e.number}`}
                      className="flex min-w-0 items-center gap-2 text-sm hover:underline"
                    >
                      <CalendarClock
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                      <span className="tabular shrink-0 text-muted-foreground">#{e.number}</span>
                      <span className="truncate" title={e.title}>
                        {e.title}
                      </span>
                    </Link>
                  ),
                )}
              </div>
            ))}
          </Card>
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lead font-semibold">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <Card className="divide-y p-0 shadow-card">
            {activity.map((a) => (
              <p key={a.id} className="flex flex-wrap gap-x-2 px-4 py-2.5 text-sm">
                <span className="min-w-0 break-words">{activityText(a)}</span>
                <span className="text-muted-foreground">· {formatRelative(a.createdAt, now)}</span>
              </p>
            ))}
          </Card>
        )}
      </section>
    </div>
  )
}

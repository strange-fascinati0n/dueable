// Home → "Project health" (second card, every role). Project-wide counts only, no names: the risk
// part uses the same rules as Early warnings (decision 84), before anyone's dismissals.
import { HeartPulse } from "lucide-react"
import { computeRisks } from "@/features/copilot/risk"
import { HEALTH_LOOK } from "@/features/projects/components/project-pills"
import {
  type Health,
  healthText,
  NOT_ENOUGH_DATA,
  onTimeWindow,
  projectHealth,
} from "@/features/projects/service"
import { manilaDay, manilaToday } from "@/lib/format"
import { cn } from "@/lib/utils"
import { dashDeliverables, dashRoles, dashTasks } from "../queries"
import type { CardProps } from "./cards"
import { CardEmpty, DashCard } from "./dash-card"

async function load(props: CardProps): Promise<Health | null> {
  const { ctx } = props
  const id = ctx.project.id
  const now = new Date(props.nowMs)
  try {
    const [tasks, deliverables, roles] = await Promise.all([
      dashTasks(id),
      dashDeliverables(id, ctx.user.id, ctx.role),
      dashRoles(id),
    ])
    const risks = computeRisks({
      tasks,
      deliverables: deliverables.map((d) => ({
        id: d.id,
        title: d.title,
        dueDay: manilaDay(d.dueAt),
        submitted: d.submitted,
        total: d.total,
      })),
      people: roles.map((r) => ({ ...r, name: "", active: true, onTimeMonth: 0 })),
      phases: [],
      today: manilaToday(now),
    })
    const high = risks.filter((r) => r.level === "high").length
    return projectHealth({
      done: tasks.filter((t) => t.status === "done").length,
      total: tasks.length,
      ...onTimeWindow(tasks, now),
      high,
      medium: risks.length - high,
    })
  } catch (e) {
    console.error("[home] card failed", { projectId: id, card: "health" })
    throw e
  }
}

export async function HealthCard(props: CardProps) {
  const health = await load(props)
  return (
    <DashCard icon={HeartPulse} title="Project health" className={props.className}>
      {health ? <HealthBody health={health} /> : <CardEmpty>{NOT_ENOUGH_DATA}</CardEmpty>}
    </DashCard>
  )
}

function HealthBody({ health }: { health: Health }) {
  const look = HEALTH_LOOK[health.level]
  const Icon = look.icon
  const parts = [
    { label: "Progress", value: health.progress, text: `${health.progress}%` },
    {
      label: "On time",
      value: health.onTime,
      text: `${health.onTime}%`,
      note: health.onTimeFromProgress
        ? "Nothing finished in 30 days: uses progress"
        : "Last 30 days",
    },
    {
      label: "Risk score",
      value: health.risk,
      text: `${health.risk}/100`,
      note: "100 = no high or medium risks",
    },
  ]
  return (
    <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-8">
      <p className="flex items-center gap-3" aria-label={healthText(health)}>
        <span className="tabular text-4xl leading-none font-semibold">{health.score}</span>
        <span className={cn("flex items-center gap-1.5 font-medium", look.text)}>
          <Icon className="size-5 shrink-0" aria-hidden />
          {health.label}
        </span>
      </p>
      <ul className="grid gap-3 sm:grid-cols-3" aria-label="Health parts">
        {parts.map((p) => (
          <li key={p.label} className="flex min-w-0 flex-col gap-1">
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-muted-foreground">{p.label}</span>
              <span className="tabular font-medium">{p.text}</span>
            </span>
            <span className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${p.value}%` }}
              />
            </span>
            {p.note ? <span className="text-xs text-muted-foreground">{p.note}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Home → "Early warnings" (first card, always shown). Leaders/Advisers: every item from the same
// panel as Insights (stored AI sentence while it still matches, dismissals). Members: their own tasks
// only, code-worded, never others' load. Levels are computed live in copilot/risk.ts.
import { CheckCircle2, Gauge } from "lucide-react"
import Link from "next/link"
import { AiBadge } from "@/components/ai-badge"
import { BriefLoader } from "@/features/copilot/components/brief-loader"
import { RiskLevelPill } from "@/features/copilot/components/risk-pill"
import {
  aiEnabled,
  latestBrief,
  loadBrief,
  loadRiskInputsLite,
  toRiskInputs,
} from "@/features/copilot/queries"
import { computeRisks } from "@/features/copilot/risk"
import { riskPanel } from "@/features/copilot/view"
import {
  emptyWarningsText,
  lastCheckedLine,
  reasonLine,
  warningRows,
} from "@/features/copilot/warnings"
import { manilaDay, manilaToday } from "@/lib/format"
import { can } from "@/server/permissions"
import { dashDeliverables, dashInsights, dashPhases, dashTasks } from "../queries"
import type { CardProps } from "./cards"
import { DashCard } from "./dash-card"

type Row = {
  key: string
  kind: "task" | "deliverable"
  id: string
  number: number | null
  title: string
  level: "high" | "medium"
  reason: string
  /** Stored AI sentence (Leaders/Advisers, while it still matches). */
  sentence: string | null
  assigneeName: string | null
}

async function load(props: CardProps) {
  const { ctx } = props
  const now = new Date(props.nowMs)
  const id = ctx.project.id
  const viewer = { id: ctx.user.id, role: ctx.role }
  const archived = Boolean(ctx.project.archivedAt)
  if (can(ctx.role, "copilot.risks.view")) {
    const [tasks, deliverables, phases, insights] = await Promise.all([
      dashTasks(id),
      dashDeliverables(id, ctx.user.id, ctx.role),
      dashPhases(id),
      dashInsights(id, ctx.user.id, true, props.nowMs),
    ])
    const panel = await riskPanel(
      ctx,
      toRiskInputs({ tasks, deliverables, phases, rows: insights.rows }),
      now,
    )
    const { rows } = warningRows(panel.rows, viewer)
    return {
      rows: rows.map((r): Row => ({
        key: r.key,
        kind: r.kind,
        id: r.id,
        number: r.number,
        title: r.title,
        level: r.level,
        reason: r.reason,
        sentence: r.ai ? r.text : null,
        assigneeName: r.assignee?.name ?? null,
      })),
      basic: panel.basic,
      needsBrief: panel.needsBrief,
      checkedDay: panel.checkedDay,
    }
  }
  // Members: own tasks only (no AI sentences, no suggested actions, no candidates).
  const today = manilaToday(now)
  const [inputs, brief] = await Promise.all([
    loadRiskInputsLite(id, viewer),
    archived ? latestBrief(id) : loadBrief(id, today),
  ])
  const { rows } = warningRows(computeRisks({ ...inputs, today }), viewer)
  return {
    rows: rows.map((r): Row => ({
      key: r.key,
      kind: r.kind,
      id: r.id,
      number: r.number,
      title: r.title,
      level: r.level,
      reason: reasonLine(r),
      sentence: null,
      assigneeName: null,
    })),
    basic: Boolean(brief?.resting) || !aiEnabled(),
    needsBrief: false,
    checkedDay: brief ? manilaDay(brief.updatedAt) : null,
  }
}

export async function EarlyWarningsCard(props: CardProps) {
  const { ctx } = props
  const base = `/p/${ctx.project.id}`
  const archived = Boolean(ctx.project.archivedAt)
  const member = ctx.role === "member"
  let data: Awaited<ReturnType<typeof load>>
  try {
    data = await load(props)
  } catch (e) {
    console.error("[home] card failed", { projectId: ctx.project.id, card: "warnings" })
    throw e
  }
  const href = (r: Row) =>
    r.kind === "task" ? `${base}/tasks?task=${r.number}` : `${base}/submissions/${r.id}`
  return (
    <DashCard
      icon={Gauge}
      title="Early warnings"
      badge={<AiBadge basic={data.basic} />}
      className={props.className}
      footer={
        !member && data.rows.length > 0
          ? { label: "See all on Insights", href: `${base}/insights#delay-risks` }
          : undefined
      }
    >
      {data.needsBrief ? <BriefLoader projectId={ctx.project.id} /> : null}
      {data.rows.length === 0 ? (
        <p className="flex items-center gap-2 py-2 text-muted-foreground">
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
          {emptyWarningsText(ctx.role)}
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {data.rows.map((r) => (
            <li
              key={r.key}
              className="flex flex-col gap-1 py-2.5 first:pt-0 sm:flex-row sm:items-start sm:gap-3"
            >
              <RiskLevelPill level={r.level} className="self-start sm:mt-0.5" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link
                  href={href(r)}
                  className="-my-1 flex min-h-11 items-center font-medium break-words underline-offset-4 hover:underline sm:min-h-0 sm:py-1"
                >
                  {r.number ? `#${r.number} ${r.title}` : r.title}
                </Link>
                <span className="text-sm break-words text-muted-foreground">
                  {r.reason}
                  {r.assigneeName ? ` · ${r.assigneeName}` : ""}
                </span>
                {r.sentence ? <span className="text-sm break-words">{r.sentence}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {archived && data.checkedDay ? (
        <p className="pt-2 text-xs text-muted-foreground">{lastCheckedLine(data.checkedDay)}</p>
      ) : null}
    </DashCard>
  )
}

// Home › Table (Leaders/Advisers only; never rendered or loaded for Members). Reuses the request's
// cached Home loaders, so the Table costs no extra queries.
import { computeRisks } from "@/features/copilot/risk"
import { toRiskInputs } from "@/features/copilot/queries"
import { manilaToday } from "@/lib/format"
import { can } from "@/server/permissions"
import { memberTable } from "../dashboard"
import { dashDeliverables, dashInsights, dashPhases, dashTasks } from "../queries"
import type { CardProps } from "./cards"
import { MemberTable } from "./member-table"

export async function MemberTableCard(props: CardProps) {
  const { ctx } = props
  if (!can(ctx.role, "insights.viewAll")) return null
  const id = ctx.project.id
  const now = new Date(props.nowMs)
  let data
  try {
    const [tasks, deliverables, phases, insights] = await Promise.all([
      dashTasks(id),
      dashDeliverables(id, ctx.user.id, ctx.role),
      dashPhases(id),
      dashInsights(id, ctx.user.id, true, props.nowMs),
    ])
    const risks = computeRisks({
      ...toRiskInputs({ tasks, deliverables, phases, rows: insights.rows }),
      today: manilaToday(now),
    })
    data = memberTable({
      people: insights.rows,
      tasks,
      risks,
      onTime: new Map(insights.rows.map((r) => [r.userId, r.c])),
      now,
    })
  } catch (e) {
    console.error("[home] card failed", { projectId: id, card: "table" })
    throw e
  }
  return (
    <section className="flex flex-col gap-3" aria-label="Team table">
      <h2 className="sr-only">Team table</h2>
      <MemberTable projectId={id} rows={data} />
    </section>
  )
}

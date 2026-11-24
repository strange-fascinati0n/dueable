// What the Home item and the Insights section show (server only).
import { usageDays } from "@/features/assistant/service"
import { formatTime } from "@/lib/format"
import type { ProjectContext } from "@/server/project-access"
import { can } from "@/server/permissions"
import { refreshesLeft } from "./budget"
import { dismissedKeys, latestBrief, loadBrief, type RiskInputs, usageFor } from "./queries"
import { computeRisks, type RiskLevel, visibleRisks } from "./risk"
import { sentenceFor } from "./risk-ai"

export type RiskRow = {
  key: string
  kind: "task" | "deliverable"
  id: string
  number: number | null
  title: string
  level: RiskLevel
  group: string | null
  text: string
  action: string | null
  ai: boolean
  assignee: { id: string; name: string } | null
  /** First candidate (tasks only) for "Reassign to …". */
  candidate: { id: string; name: string } | null
}

export type RiskPanel = {
  rows: RiskRow[]
  /** No brief yet today: the client asks for one (first visit of the day). */
  needsBrief: boolean
  updated: string | null
  resting: boolean
  canAct: boolean
  refreshesLeft: number
}

export async function riskPanel(
  ctx: ProjectContext,
  inputs: RiskInputs,
  now: Date,
): Promise<RiskPanel> {
  const projectId = ctx.project.id
  const days = usageDays(now)
  const archived = Boolean(ctx.project.archivedAt)
  const canAct = can(ctx.role, "copilot.risks.act") && !archived
  const [brief, dismissed, usage] = await Promise.all([
    archived ? latestBrief(projectId) : loadBrief(projectId, days.manila),
    dismissedKeys(projectId, ctx.user.id, days.manila),
    canAct ? usageFor(projectId, "risk", days) : Promise.resolve({ used: 0, appNeurons: 0 }),
  ])
  // Facts are always live (computed now); stored AI sentences are reused while they still hold.
  const risks = visibleRisks(computeRisks({ ...inputs, today: days.manila }), dismissed)
  const rows = risks.map((r): RiskRow => {
    const s = sentenceFor(r, brief?.data ?? null, now)
    const c = r.kind === "task" && !archived ? (r.candidates[0] ?? null) : null
    return {
      key: r.key,
      kind: r.kind,
      id: r.id,
      number: r.number,
      title: r.title,
      level: r.level,
      group: r.group,
      text: s.text,
      action: s.action,
      ai: s.ai,
      assignee: r.assigneeId ? { id: r.assigneeId, name: r.assigneeName ?? "Former member" } : null,
      candidate: c ? { id: c.userId, name: c.name } : null,
    }
  })
  return {
    rows,
    needsBrief: !archived && !brief,
    updated: brief ? formatTime(brief.updatedAt) : null,
    resting: Boolean(brief?.resting) && rows.length > 0,
    canAct,
    refreshesLeft: canAct ? refreshesLeft(Boolean(ctx.project.isDemo), usage.used) : 0,
  }
}

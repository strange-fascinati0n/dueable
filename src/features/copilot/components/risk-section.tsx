"use client"

import { AlertTriangle, Clock, RefreshCw, Sparkles, X } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useAction } from "@/components/use-action"
import { updateTask } from "@/features/tasks/actions"
import { dismissRisk, refreshRiskBrief } from "../actions"
import { AI_LABEL, RESTING } from "../budget"
import type { RiskPanel, RiskRow } from "../view"

export function RiskLevelPill({ level }: { level: RiskRow["level"] }) {
  return level === "high" ? (
    <StatusPill tone="danger" icon={AlertTriangle}>
      High risk
    </StatusPill>
  ) : (
    <StatusPill tone="warning" icon={Clock}>
      Medium risk
    </StatusPill>
  )
}

function groups(rows: RiskRow[]) {
  const map = new Map<string | null, RiskRow[]>()
  for (const r of rows) map.set(r.group, [...(map.get(r.group) ?? []), r])
  return [...map.entries()].sort(([a], [b]) => (a === null ? 1 : 0) - (b === null ? 1 : 0))
}

/** Insights → "Delay risks": the full list, Refresh, Reassign (confirm) and Dismiss for today. */
export function RiskSection({ projectId, panel }: { projectId: string; panel: RiskPanel }) {
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState<RiskRow | null>(null)
  const anyAi = panel.rows.some((r) => r.ai)
  const href = (r: RiskRow) =>
    r.kind === "task"
      ? `/p/${projectId}/tasks?task=${r.number}`
      : `/p/${projectId}/submissions/${r.id}`

  return (
    <section id="delay-risks" className="flex scroll-mt-20 flex-col gap-3" aria-label="Delay risks">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-lead font-semibold">Delay risks</h3>
        {panel.updated ? (
          <span className="text-xs text-muted-foreground">Updated {panel.updated}</span>
        ) : null}
        {panel.canAct ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            data-print="hide"
            disabled={pending || panel.refreshesLeft <= 0}
            title={panel.refreshesLeft <= 0 ? "No refreshes left today" : undefined}
            onClick={() => run(() => refreshRiskBrief({ projectId }), { success: "Risks updated" })}
          >
            <RefreshCw className="size-4" aria-hidden />
            {panel.refreshesLeft <= 0 ? "Refresh (none left today)" : "Refresh"}
          </Button>
        ) : null}
      </div>

      {panel.rows.length === 0 ? (
        <Card className="p-4 text-sm text-muted-foreground shadow-card">
          Nothing looks at risk of delay in the next 14 days.
        </Card>
      ) : (
        <>
          {anyAi ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="size-3.5" aria-hidden /> {AI_LABEL}
            </p>
          ) : panel.resting ? (
            <p className="text-xs text-muted-foreground">{RESTING}</p>
          ) : null}
          {groups(panel.rows).map(([group, rows]) => (
            <div key={group ?? "-"} className="flex flex-col gap-2">
              {group ? (
                <h4 className="text-sm font-medium text-muted-foreground">{group}</h4>
              ) : null}
              <Card className="divide-y p-0 shadow-card">
                {rows.map((r) => (
                  <div key={r.key} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <RiskLevelPill level={r.level} />
                      <Link
                        href={href(r)}
                        className="min-w-0 truncate text-sm font-medium underline-offset-4 hover:underline"
                        title={r.title}
                      >
                        {r.number !== null ? `#${r.number} ` : ""}
                        {r.title}
                      </Link>
                    </div>
                    <p className="text-sm break-words">{r.text}</p>
                    {r.action ? (
                      <p className="text-sm break-words text-muted-foreground">{r.action}</p>
                    ) : null}
                    {panel.canAct ? (
                      <div className="flex flex-wrap gap-2" data-print="hide">
                        {r.candidate ? (
                          <Button size="sm" disabled={pending} onClick={() => setConfirm(r)}>
                            {r.assignee ? "Reassign" : "Assign"} to {r.candidate.name}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() =>
                            run(() => dismissRisk({ projectId, key: r.key }), {
                              success: "Dismissed for today",
                            })
                          }
                        >
                          <X className="size-4" aria-hidden /> Dismiss for today
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </Card>
            </div>
          ))}
        </>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm?.candidate
            ? confirm.assignee
              ? `Move #${confirm.number} "${confirm.title}" from ${confirm.assignee.name} to ${confirm.candidate.name}?`
              : `Assign #${confirm.number} "${confirm.title}" to ${confirm.candidate.name}?`
            : ""
        }
        description="They'll get the usual assignment notification."
        confirmLabel={confirm?.assignee ? "Reassign" : "Assign"}
        onConfirm={() => {
          const r = confirm
          setConfirm(null)
          if (!r?.candidate) return
          run(() => updateTask({ taskId: r.id, assigneeId: r.candidate!.id }), {
            success: `#${r.number} assigned to ${r.candidate.name}`,
          })
        }}
      />
    </section>
  )
}

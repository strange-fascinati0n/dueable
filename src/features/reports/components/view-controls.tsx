"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import {
  checkRange,
  matchQuickPick,
  type DayRange,
  type ReportTemplate,
  viewHref,
} from "../service"
import { PeriodPicker, type PeriodValue, TemplateSwitch } from "./period-picker"

/** Unsaved report: the period and template live in the URL. */
export function ViewControls({
  projectId,
  range,
  template,
  nowMs,
  custom = false,
}: {
  projectId: string
  range: DayRange
  template: ReportTemplate
  nowMs: number
  /** Open with "Custom" selected (the list page's "Custom range"). */
  custom?: boolean
}) {
  const router = useRouter()
  const [value, setValue] = useState<PeriodValue>({
    ...range,
    pick: custom ? "custom" : (matchQuickPick(range, new Date(nowMs)) ?? "custom"),
  })
  const go = (r: DayRange, t: ReportTemplate) =>
    router.push(viewHref(projectId, r, t), { scroll: false })
  return (
    <div
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card"
      data-print="hide"
    >
      <PeriodPicker
        value={value}
        nowMs={nowMs}
        onChange={(v) => {
          setValue(v)
          if (checkRange(v.from, v.to) === null) go(v, template)
        }}
      />
      <TemplateSwitch value={template} onChange={(t) => go(value, t)} />
    </div>
  )
}

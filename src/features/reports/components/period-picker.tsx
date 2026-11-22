"use client"

import { useId } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import {
  checkRange,
  type DayRange,
  QUICK_LABEL,
  QUICK_PICKS,
  type QuickPick,
  quickRange,
  type ReportTemplate,
  TEMPLATE_CHOICE,
  TEMPLATES,
} from "../service"

export type PeriodValue = DayRange & { pick: QuickPick | "custom" }

const segBtn = (on: boolean) =>
  cn(
    "inline-flex h-9 items-center justify-center rounded-md px-3 text-sm whitespace-nowrap pointer-coarse:h-11",
    on ? "bg-card font-medium shadow-card" : "text-muted-foreground hover:text-foreground",
  )

/** Quick picks (segmented) + "Custom" revealing native Start/End date inputs. */
export function PeriodPicker({
  value,
  onChange,
  nowMs,
  className,
}: {
  value: PeriodValue
  onChange: (v: PeriodValue) => void
  nowMs: number
  className?: string
}) {
  const id = useId()
  const error = value.pick === "custom" ? checkRange(value.from, value.to) : null
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:flex sm:flex-wrap"
        role="radiogroup"
        aria-label="Period"
      >
        {QUICK_PICKS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={value.pick === p}
            className={cn(segBtn(value.pick === p), "sm:flex-1")}
            onClick={() => onChange({ ...quickRange(p, new Date(nowMs)), pick: p })}
          >
            {QUICK_LABEL[p]}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={value.pick === "custom"}
          className={cn(segBtn(value.pick === "custom"), "col-span-2 sm:flex-1")}
          onClick={() => onChange({ ...value, pick: "custom" })}
        >
          Custom
        </button>
      </div>
      {value.pick === "custom" ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-from`}>Start</Label>
              <Input
                id={`${id}-from`}
                type="date"
                value={value.from}
                aria-invalid={Boolean(error)}
                onChange={(e) => onChange({ ...value, from: e.target.value })}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`${id}-to`}>End</Label>
              <Input
                id={`${id}-to`}
                type="date"
                value={value.to}
                min={value.from || undefined}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${id}-err` : undefined}
                onChange={(e) => onChange({ ...value, to: e.target.value })}
              />
            </div>
          </div>
          {error ? (
            <p id={`${id}-err`} className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** Compact "Adviser | Funder" switch (unsaved report view). */
export function TemplateSwitch({
  value,
  onChange,
}: {
  value: ReportTemplate
  onChange: (t: ReportTemplate) => void
}) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-1" role="radiogroup" aria-label="Template">
      {TEMPLATES.map((t) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={value === t}
          className={cn(segBtn(value === t), "flex-1")}
          onClick={() => onChange(t)}
        >
          {TEMPLATE_CHOICE[t].label}
        </button>
      ))}
    </div>
  )
}

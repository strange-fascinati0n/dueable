"use client"

import { BarChart3 } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { niceScale } from "../dashboard"
import { CardEmpty, DashCard } from "./dash-card"

export type ChartPoint = { label: string; weekOf: string; due: number; done: number }
export type ChartSeries = { points: ChartPoint[]; empty: boolean; summary: string }
type Kind = "tasks" | "submissions"

const TEXT: Record<Kind, { toggle: string; done: string; own: string; empty: string }> = {
  tasks: {
    toggle: "Tasks",
    done: "Completed",
    own: "Your tasks",
    empty: "Your weekly chart appears once tasks have due dates.",
  },
  submissions: {
    toggle: "Submissions",
    done: "Received",
    own: "Your submissions",
    empty: "Your weekly chart appears once deliverables have due dates.",
  },
}

/**
 * Due vs completed per Manila week (Tasks) or due vs received (Submissions). The server sends both
 * series, already limited to what the viewer may see; this only switches and shows tooltips.
 */
export function WeeklyChart({
  series,
  own,
  className,
}: {
  series: Record<Kind, ChartSeries>
  /** Members: their own numbers only (subtitle says so). */
  own: boolean
  className?: string
}) {
  const [kind, setKind] = useState<Kind>("tasks")
  const s = series[kind]
  const t = TEXT[kind]
  return (
    <DashCard
      icon={BarChart3}
      title="Weekly progress"
      subtitle={own ? t.own : undefined}
      className={className}
      action={
        <div className="inline-flex rounded-lg bg-muted p-1" role="group" aria-label="Chart data">
          {(["tasks", "submissions"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "inline-flex h-8 items-center justify-center rounded-md px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-10",
                kind === k ? "bg-card font-medium shadow-card" : "text-muted-foreground",
              )}
            >
              {TEXT[k].toggle}
            </button>
          ))}
        </div>
      }
    >
      {s.empty ? (
        <CardEmpty>{t.empty}</CardEmpty>
      ) : (
        <Bars key={kind} series={s} doneLabel={t.done} />
      )}
    </DashCard>
  )
}

function Bars({ series, doneLabel }: { series: ChartSeries; doneLabel: string }) {
  const { points } = series
  const [active, setActive] = useState<number | null>(null)
  const [focus, setFocus] = useState(points.length - 1)
  const root = useRef<HTMLDivElement>(null)
  const cols = useRef<(HTMLButtonElement | null)[]>([])
  const { top, ticks } = niceScale(Math.max(0, ...points.flatMap((p) => [p.due, p.done])))
  const pct = (n: number) => `${(n / top) * 100}%`

  // Tap elsewhere or Esc closes the tooltip (touch has no hover; a tap may not move focus).
  useEffect(() => {
    if (active === null) return
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setActive(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null)
    }
    document.addEventListener("pointerdown", close)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("pointerdown", close)
      document.removeEventListener("keydown", esc)
    }
  }, [active])

  const move = (i: number) => {
    const n = Math.max(0, Math.min(points.length - 1, i))
    setFocus(n)
    cols.current[n]?.focus()
  }
  const tip = (p: ChartPoint) => `Due ${p.due} · ${doneLabel} ${p.done}`

  return (
    <figure className="flex flex-col gap-3" ref={root}>
      <figcaption className="sr-only">{series.summary}</figcaption>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
        <li className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-chart-1" /> Due
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-chart-2" /> {doneLabel}
        </li>
      </ul>
      <div className="flex gap-1.5">
        {/* Y axis */}
        <div className="relative h-48 w-5 shrink-0 text-[11px] text-muted-foreground" aria-hidden>
          {ticks.map((v) => (
            <span
              key={v}
              className="tabular absolute right-0 translate-y-1/2 leading-none"
              style={{ bottom: pct(v) }}
            >
              {v}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="relative h-48">
            {ticks.map((v) => (
              <span
                key={v}
                className="absolute inset-x-0 border-t border-border"
                style={{ bottom: pct(v) }}
                aria-hidden
              />
            ))}
            <div
              className="absolute inset-0 flex"
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") move(focus + 1)
                else if (e.key === "ArrowLeft") move(focus - 1)
                else if (e.key === "Home") move(0)
                else if (e.key === "End") move(points.length - 1)
                else return
                e.preventDefault()
              }}
              onMouseLeave={() => setActive(null)}
            >
              {points.map((p, i) => (
                <button
                  key={p.weekOf}
                  ref={(el) => {
                    cols.current[i] = el
                  }}
                  type="button"
                  data-print-keep
                  tabIndex={i === focus ? 0 : -1}
                  aria-label={`Week of ${p.weekOf}: ${tip(p)}`}
                  onFocus={() => {
                    setFocus(i)
                    setActive(i)
                  }}
                  onBlur={() => setActive((a) => (a === i ? null : a))}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => setActive(i)}
                  className={cn(
                    "group relative flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    active === i && "bg-muted/60",
                  )}
                >
                  <span
                    className="w-[30%] max-w-3.5 rounded-t-sm bg-chart-1"
                    style={{ height: pct(p.due) }}
                  />
                  <span
                    className="w-[30%] max-w-3.5 rounded-t-sm bg-chart-2"
                    style={{ height: pct(p.done) }}
                  />
                </button>
              ))}
            </div>
            {active !== null ? (
              <div
                role="status"
                data-print="hide"
                className={cn(
                  "pointer-events-none absolute -top-2 z-10 w-max max-w-44 -translate-y-full rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md",
                  active === 0
                    ? "translate-x-0"
                    : active === points.length - 1
                      ? "-translate-x-full"
                      : "-translate-x-1/2",
                )}
                style={{
                  left:
                    active === 0
                      ? 0
                      : active === points.length - 1
                        ? "100%"
                        : `${((active + 0.5) / points.length) * 100}%`,
                }}
              >
                <p className="font-medium">Week of {points[active].weekOf}</p>
                <p className="tabular text-muted-foreground">{tip(points[active])}</p>
              </div>
            ) : null}
          </div>
          {/* X axis */}
          <div className="mt-1.5 flex" aria-hidden>
            {points.map((p) => (
              <span
                key={p.weekOf}
                className="min-w-0 flex-1 text-center text-[11px] leading-tight break-words text-muted-foreground"
              >
                {p.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>Weekly numbers</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Due</th>
            <th scope="col">{doneLabel}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.weekOf}>
              <th scope="row">{p.weekOf}</th>
              <td>{p.due}</td>
              <td>{p.done}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

"use client"

// Your projects › Overview (Leaders/Advisers): one sortable table, grouped by school when the rows
// have ≥ 2 schools. Phones get one card per project with the same fields (no sideways scrolling)
// and a native "Sort by" select. Rows arrive already filtered to led/advised projects (server).
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { SortDir } from "@/lib/sort"
import { type Health, type OverviewSortKey, type ProjectStatus, sortProjects } from "../service"
import { DoneBars, HealthPill, ProgressLine, ProjectStatusPill } from "./project-pills"

export type OverviewItem = {
  id: string
  name: string
  place: string | null
  status: ProjectStatus
  health: Health | null
  progress: number | null
  overdue: number
  high: number
  nextDue: string | null
  /** "Dec 9" or "—". */
  nextLabel: string
  doneWeeks: { label: string; done: number }[]
  doneLabel: string
}

export type OverviewGroup = { key: string; label: string; totals: string; items: OverviewItem[] }

const COLUMNS: { key: OverviewSortKey | null; label: string }[] = [
  { key: "name", label: "Project" },
  { key: "status", label: "Status" },
  { key: "health", label: "Health" },
  { key: "progress", label: "Progress" },
  { key: "overdue", label: "Overdue" },
  { key: "high", label: "High risks" },
  { key: null, label: "Done per week" },
  { key: "next", label: "Next deadline" },
]

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "name:asc", label: "Project (A–Z)" },
  { value: "status:asc", label: "Status (at risk first)" },
  { value: "health:asc", label: "Health (lowest first)" },
  { value: "health:desc", label: "Health (highest first)" },
  { value: "progress:asc", label: "Progress (lowest first)" },
  { value: "overdue:desc", label: "Overdue (most first)" },
  { value: "high:desc", label: "High risks (most first)" },
  { value: "next:asc", label: "Next deadline (soonest first)" },
]

/** Names A→Z, status at-risk first and deadlines soonest first on a first click; numbers biggest first. */
function firstDir(key: OverviewSortKey): SortDir {
  return key === "name" || key === "status" || key === "next" ? "asc" : "desc"
}

export function ProjectsOverview({
  groups,
  items,
}: {
  /** Null when not grouped (fewer than 2 schools). */
  groups: OverviewGroup[] | null
  items: OverviewItem[]
}) {
  const [sort, setSort] = useState<{ key: OverviewSortKey; dir: SortDir }>({
    key: "status",
    dir: "asc",
  })
  const sections: {
    key: string
    label: string | null
    totals: string | null
    items: OverviewItem[]
  }[] = groups
    ? groups.map((g) => ({ ...g, items: sortProjects(g.items, sort.key, sort.dir) }))
    : [{ key: "all", label: null, totals: null, items: sortProjects(items, sort.key, sort.dir) }]

  const onHeader = (key: OverviewSortKey) =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) },
    )

  return (
    <div className="flex flex-col gap-4">
      {/* Phones and small tablets: cards + native sort. */}
      <div className="flex flex-col gap-4 md:hidden">
        <label className="flex items-center gap-2 self-start text-sm" data-print="hide">
          <span className="text-muted-foreground">Sort by</span>
          <select
            className="h-11 rounded-md border bg-card px-2 text-sm"
            value={`${sort.key}:${sort.dir}`}
            onChange={(e) => {
              const [key, dir] = e.target.value.split(":") as [OverviewSortKey, SortDir]
              setSort({ key, dir })
            }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {sections.map((s) => (
          <section key={s.key} className="flex flex-col gap-3" aria-label={s.label ?? "Projects"}>
            {s.label ? <GroupHeading label={s.label} totals={s.totals} /> : null}
            {s.items.map((p) => (
              <OverviewCard key={p.id} p={p} />
            ))}
          </section>
        ))}
      </div>

      {/* md and up: one table. */}
      <Card className="hidden overflow-x-auto p-0 shadow-card md:block" data-print="table">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.label}
                  scope="col"
                  className="px-3 py-2 font-medium whitespace-nowrap first:pl-4 last:pr-4"
                  aria-sort={
                    c.key && sort.key === c.key
                      ? sort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  {c.key ? (
                    <button
                      type="button"
                      onClick={() => onHeader(c.key!)}
                      className="-mx-1 inline-flex min-h-9 items-center gap-1 rounded px-1 hover:text-foreground"
                    >
                      {c.label}
                      <SortIcon active={sort.key === c.key} dir={sort.dir} />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {sections.map((s) => (
            <tbody key={s.key} className="divide-y border-b last:border-b-0">
              {s.label ? (
                <tr className="bg-muted/50">
                  <th colSpan={COLUMNS.length} scope="colgroup" className="px-4 py-2 text-left">
                    <GroupHeading label={s.label} totals={s.totals} />
                  </th>
                </tr>
              ) : null}
              {s.items.map((p) => (
                <tr key={p.id} className="align-middle">
                  <th scope="row" className="max-w-64 px-3 py-3 pl-4 text-left font-normal">
                    <Link
                      href={`/p/${p.id}`}
                      className="block truncate font-medium underline-offset-4 hover:underline"
                      title={p.name}
                    >
                      {p.name}
                    </Link>
                    {p.place ? (
                      <span
                        className="block truncate text-xs text-muted-foreground"
                        title={p.place}
                      >
                        {p.place}
                      </span>
                    ) : null}
                  </th>
                  <td className="px-3 py-3">
                    <ProjectStatusPill status={p.status} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <HealthPill health={p.health} />
                  </td>
                  <td className="min-w-36 px-3 py-3">
                    <ProgressLine progress={p.progress} />
                  </td>
                  <td className="tabular px-3 py-3">{p.overdue}</td>
                  <td className="tabular px-3 py-3">{p.high}</td>
                  <td className="px-3 py-3">
                    <DoneBars weeks={p.doneWeeks} label={p.doneLabel} />
                  </td>
                  <td className="px-3 py-3 pr-4 whitespace-nowrap">{p.nextLabel}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Card>
    </div>
  )
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown
  return <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden />
}

function GroupHeading({ label, totals }: { label: string; totals: string | null }) {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
      <span className="min-w-0 truncate font-semibold text-foreground" title={label}>
        {label}
      </span>
      {totals ? <span className="font-normal text-muted-foreground">{totals}</span> : null}
    </span>
  )
}

function OverviewCard({ p }: { p: OverviewItem }) {
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-4 shadow-card">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/p/${p.id}`}
          className="truncate text-lead font-semibold underline-offset-4 hover:underline"
          title={p.name}
        >
          {p.name}
        </Link>
        {p.place ? (
          <span className="truncate text-sm text-muted-foreground" title={p.place}>
            {p.place}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <ProjectStatusPill status={p.status} />
        <HealthPill health={p.health} />
      </div>
      <ProgressLine progress={p.progress} />
      <dl className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Overdue</dt>
          <dd className="tabular font-medium">{p.overdue}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">High risks</dt>
          <dd className="tabular font-medium">{p.high}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Next deadline</dt>
          <dd className="font-medium">{p.nextLabel}</dd>
        </div>
      </dl>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Done per week</span>
        <DoneBars weeks={p.doneWeeks} label={p.doneLabel} />
      </div>
    </Card>
  )
}

"use client"

import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { useState } from "react"
import { RolePill } from "@/components/role-pill"
import { Card } from "@/components/ui/card"
import { rateText, rateTitle } from "@/features/meetings/service"
import { cn } from "@/lib/utils"
import type { ContributionRow } from "../queries"
import {
  type Contribution,
  defaultDir,
  FORMER_MEMBERS,
  NO_TASKS,
  onTimeText,
  onTimeTitle,
  type SortDir,
  type SortKey,
  sortRows,
  subsText,
  subsTitle,
} from "../service"

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Member" },
  { key: "done", label: "Done" },
  { key: "onTime", label: "On time" },
  { key: "open", label: "Open" },
  { key: "overdue", label: "Overdue" },
  { key: "subs", label: "Submissions" },
  { key: "meetings", label: "Meetings" },
  { key: "comments", label: "Comments" },
]

function Overdue({ n, className }: { n: number; className?: string }) {
  if (n === 0) return <span className={cn("tabular", className)}>0</span>
  return (
    <span
      className={cn(
        "tabular inline-flex items-center gap-1 rounded-full bg-danger/12 px-2 font-medium text-danger",
        className,
      )}
      title={`${n} overdue`}
    >
      <AlertTriangle className="size-3.5" aria-hidden />
      {n}
    </span>
  )
}

function Cells({ c }: { c: Contribution }) {
  return (
    <>
      <td className="tabular px-3 py-2.5 text-right">{c.done}</td>
      <td className="tabular px-3 py-2.5 text-right" title={onTimeTitle(c)}>
        {onTimeText(c)}
      </td>
      <td className="tabular px-3 py-2.5 text-right">{c.open}</td>
      <td className="px-3 py-2.5 text-right">
        <Overdue n={c.overdue} />
      </td>
      <td className="tabular px-3 py-2.5 text-right" title={subsTitle(c)}>
        {subsText(c)}
      </td>
      <td className="tabular px-3 py-2.5 text-right" title={rateTitle(c.meetings)}>
        {rateText(c.meetings)}
      </td>
      <td className="tabular px-3 py-2.5 text-right">{c.comments}</td>
    </>
  )
}

function NameCell({ row }: { row: ContributionRow }) {
  return (
    <th
      scope="row"
      className="sticky left-0 z-10 max-w-64 bg-card px-3 py-2.5 text-left font-normal"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate font-medium" title={row.name}>
          {row.name}
        </span>
        {row.former ? null : <RolePill role={row.role} className="hidden lg:inline-flex" />}
      </div>
      {row.c.assigned === 0 ? (
        <span className="block text-xs text-muted-foreground">{NO_TASKS}</span>
      ) : null}
    </th>
  )
}

/** Desktop table: sticky name column, sortable headers (default: name A→Z). */
export function ContributionTable({
  rows,
  former,
}: {
  rows: ContributionRow[]
  former: ContributionRow[]
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "name", dir: "asc" })
  const toggle = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: defaultDir(key) },
    )
  const sorted = sortRows(rows, sort.key, sort.dir)
  const sortedFormer = sortRows(former, sort.key, sort.dir)
  return (
    <Card className="overflow-x-auto p-0 shadow-card" data-print="table">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            {COLUMNS.map((col, i) => {
              const active = sort.key === col.key
              const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                  className={cn(
                    "px-1 py-1 font-medium",
                    i === 0 ? "sticky left-0 z-10 bg-card text-left" : "text-right",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggle(col.key)}
                    className={cn(
                      "inline-flex h-9 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground",
                      active && "text-foreground",
                    )}
                  >
                    {col.label}
                    <Icon className="size-3.5 opacity-60" data-print="hide" aria-hidden />
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y">
          {sorted.map((r) => (
            <tr key={r.userId}>
              <NameCell row={r} />
              <Cells c={r.c} />
            </tr>
          ))}
        </tbody>
        {sortedFormer.length ? (
          <tbody className="divide-y border-t text-muted-foreground">
            <tr>
              <th
                scope="rowgroup"
                colSpan={COLUMNS.length}
                className="sticky left-0 bg-muted/50 px-3 py-2 text-left text-xs font-medium"
              >
                {FORMER_MEMBERS}
              </th>
            </tr>
            {sortedFormer.map((r) => (
              <tr key={r.userId}>
                <NameCell row={r} />
                <Cells c={r.c} />
              </tr>
            ))}
          </tbody>
        ) : null}
      </table>
    </Card>
  )
}

function Stat({
  label,
  children,
  title,
}: {
  label: string
  children: React.ReactNode
  title?: string
}) {
  return (
    <div className="flex flex-col" title={title}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular font-medium">{children}</dd>
    </div>
  )
}

/** One card per person (phone; also the Member's own "Your contribution" card). */
export function ContributionCard({ row, heading }: { row: ContributionRow; heading?: string }) {
  const c = row.c
  return (
    <Card className="flex flex-col gap-3 p-4 shadow-card" data-print="card">
      {heading ? <h3 className="text-lead">{heading}</h3> : null}
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="font-medium break-words">{row.name}</span>
          {c.assigned === 0 ? (
            <span className="text-xs text-muted-foreground">{NO_TASKS}</span>
          ) : null}
        </div>
        {row.former ? null : <RolePill role={row.role} />}
      </div>
      <dl className="grid grid-cols-3 gap-x-4 gap-y-3">
        <Stat label="Done">{c.done}</Stat>
        <Stat label="On time" title={onTimeTitle(c)}>
          {onTimeText(c)}
        </Stat>
        <Stat label="Open">{c.open}</Stat>
        <Stat label="Overdue">
          <Overdue n={c.overdue} className="text-sm" />
        </Stat>
        <Stat label="Submissions on time" title={subsTitle(c)}>
          {subsText(c)}
        </Stat>
        <Stat label="Meetings" title={rateTitle(c.meetings)}>
          {rateText(c.meetings)}
        </Stat>
        <Stat label="Comments">{c.comments}</Stat>
      </dl>
      <p className="text-xs text-muted-foreground">{subsTitle(c)}</p>
    </Card>
  )
}

export function ContributionCards({
  rows,
  former,
}: {
  rows: ContributionRow[]
  former: ContributionRow[]
}) {
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => (
        <ContributionCard key={r.userId} row={r} />
      ))}
      {former.length ? (
        <>
          <h3 className="pt-2 text-sm font-medium text-muted-foreground">{FORMER_MEMBERS}</h3>
          {former.map((r) => (
            <ContributionCard key={r.userId} row={r} />
          ))}
        </>
      ) : null}
    </div>
  )
}

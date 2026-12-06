"use client"

// Home › Table (Leaders/Advisers): one row per active Leader/Member, sortable by any column; a row
// opens Work filtered by that person. Phones get one card per person and a native "Sort by".
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { Card } from "@/components/ui/card"
import type { SortDir } from "@/lib/sort"
import { cn } from "@/lib/utils"
import { defaultDir, type MemberTableRow, sortMemberTable, type TableKey } from "../dashboard"

const COLUMNS: { key: TableKey; label: string }[] = [
  { key: "name", label: "Person" },
  { key: "open", label: "Open" },
  { key: "dueWeek", label: "Due this week" },
  { key: "overdue", label: "Overdue" },
  { key: "doneWeek", label: "Done this week" },
  { key: "onTime", label: "On time (30 days)" },
  { key: "high", label: "High risks" },
]

const show = (r: MemberTableRow, key: TableKey) =>
  key === "onTime" ? (r.onTime === null ? "—" : `${r.onTime}%`) : String(r[key])

export function MemberTable({ projectId, rows }: { projectId: string; rows: MemberTableRow[] }) {
  const [sort, setSort] = useState<{ key: TableKey; dir: SortDir }>({ key: "name", dir: "asc" })
  const sorted = sortMemberTable(rows, sort.key, sort.dir)
  const href = (r: MemberTableRow) => `/p/${projectId}/tasks?assignee=${r.userId}`
  const onHeader = (key: TableKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: defaultDir(key) },
    )

  if (rows.length === 0) {
    return (
      <Card className="p-4 text-sm text-muted-foreground shadow-card">
        No Leaders or Members yet.
      </Card>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-3 md:hidden">
        <label className="flex items-center gap-2 self-start text-sm">
          <span className="text-muted-foreground">Sort by</span>
          <select
            className="h-11 rounded-md border bg-card px-2 text-sm"
            value={sort.key}
            onChange={(e) => {
              const key = e.target.value as TableKey
              setSort({ key, dir: defaultDir(key) })
            }}
          >
            {COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.key === "name" ? "Name (A–Z)" : `${c.label} (most first)`}
              </option>
            ))}
          </select>
        </label>
        <ul className="flex flex-col gap-3">
          {sorted.map((r) => (
            <li key={r.userId}>
              <Link href={href(r)} className="block rounded-xl focus-visible:outline-2">
                <Card className="gap-3 p-4 shadow-card hover:border-primary/40">
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate font-semibold" title={r.name}>
                      {r.name}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </span>
                  <dl className="grid grid-cols-3 gap-x-2 gap-y-2 text-sm">
                    {COLUMNS.slice(1).map((c) => (
                      <div key={c.key} className="min-w-0">
                        <dt className="text-xs text-muted-foreground">{c.label}</dt>
                        <dd className="tabular font-medium">{show(r, c.key)}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <Card className="hidden overflow-x-auto p-0 shadow-card md:block">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-muted-foreground">
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="px-3 py-2 font-medium whitespace-nowrap first:pl-4 last:pr-4"
                  aria-sort={
                    sort.key === c.key
                      ? sort.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  <button
                    type="button"
                    onClick={() => onHeader(c.key)}
                    className="-mx-1 inline-flex min-h-9 items-center gap-1 rounded px-1 hover:text-foreground"
                  >
                    {c.label}
                    <SortIcon active={sort.key === c.key} dir={sort.dir} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {sorted.map((r) => (
              <tr key={r.userId} className="hover:bg-muted/50">
                <th scope="row" className="max-w-56 px-3 py-2.5 pl-4 text-left font-medium">
                  <Link
                    href={href(r)}
                    className="block truncate underline-offset-4 hover:underline"
                    title={`See ${r.name}'s tasks`}
                  >
                    {r.name}
                  </Link>
                </th>
                {COLUMNS.slice(1).map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "tabular px-3 py-2.5 last:pr-4",
                      c.key === "overdue" && r.overdue > 0 && "font-semibold text-danger",
                      c.key === "high" && r.high > 0 && "font-semibold text-danger",
                    )}
                  >
                    {show(r, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown
  return <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden />
}

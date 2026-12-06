import { AlertTriangle, CalendarClock, CheckCircle2, HardDrive } from "lucide-react"
import Link from "next/link"
import { RolePill } from "@/components/role-pill"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { MemberRole } from "@/server/db/schema"
import type { ProjectStatus } from "../service"
import { ProgressLine, ProjectStatusPill } from "./project-pills"

export type ListItem = {
  id: string
  name: string
  /** "PUP Manila · BSIT 3-1" or null. */
  place: string | null
  role: MemberRole
  archived: boolean
  status: ProjectStatus
  progress: number | null
  /** "2 overdue" / "1 overdue for you" / "None overdue". */
  overdueText: string
  overdue: number
  /** "Due Dec 9" / "Your next: Dec 9" / "No deadlines". */
  nextText: string
  filesText: string
  showReports: boolean
}

/** Your projects › List: one row per project (a stacked card on phones). */
export function ProjectList({ items }: { items: ListItem[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((p) => (
        <li key={p.id}>
          <ProjectRowCard p={p} />
        </li>
      ))}
    </ul>
  )
}

function ProjectRowCard({ p }: { p: ListItem }) {
  const base = `/p/${p.id}`
  return (
    <Card className="grid min-w-0 gap-3 p-4 shadow-card md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)_15rem] md:items-center md:gap-5">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="min-w-0 truncate text-lead font-semibold" title={p.name}>
          <Link href={base} className="underline-offset-4 hover:underline">
            {p.name}
          </Link>
        </h2>
        {p.place ? (
          <p className="truncate text-sm text-muted-foreground" title={p.place}>
            {p.place}
          </p>
        ) : null}
        <div>
          <RolePill role={p.role} />
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-start">
        <ProjectStatusPill status={p.status} />
        {p.status.detail ? (
          <span className="text-sm text-muted-foreground">{p.status.detail}</span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        {/* No tasks: the status line already says "No tasks yet". */}
        {p.progress === null ? null : <ProgressLine progress={p.progress} />}
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            {p.overdue > 0 ? (
              <AlertTriangle className="size-4 text-danger" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )}
            <span className={p.overdue > 0 ? "font-medium text-foreground" : undefined}>
              {p.overdueText}
            </span>
          </span>
          <span className="flex items-center gap-1">
            <CalendarClock className="size-4" aria-hidden />
            {p.nextText}
          </span>
          <span className="flex items-center gap-1">
            <HardDrive className="size-4" aria-hidden />
            {p.filesText}
          </span>
        </p>
      </div>

      <div className="flex flex-wrap gap-2 md:justify-end">
        <Button asChild variant="outline">
          <Link href={base} aria-label={`Open ${p.name}`}>
            Open
          </Link>
        </Button>
        {p.archived ? null : (
          <>
            <Button asChild variant="outline">
              <Link href={`${base}/tasks`} aria-label={`Work in ${p.name}`}>
                Work
              </Link>
            </Button>
            {p.showReports ? (
              <Button asChild variant="outline">
                <Link href={`${base}/reports`} aria-label={`Reports for ${p.name}`}>
                  Reports
                </Link>
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Card>
  )
}

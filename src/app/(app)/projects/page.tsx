import type { Metadata } from "next"
import Link from "next/link"
import { EmptyState } from "@/components/empty-state"
import {
  JoinWithCodeButton,
  NewProjectButton,
} from "@/features/projects/components/project-buttons"
import { type ListItem, ProjectList } from "@/features/projects/components/project-list"
import {
  type OverviewItem,
  ProjectsOverview,
} from "@/features/projects/components/projects-overview"
import { listMyProjects, type ProjectRow } from "@/features/projects/queries"
import {
  canSeeOverview,
  doneWeeksLabel,
  filesLine,
  groupBySchool,
  groupTotals,
  overviewRows,
  schoolLine,
} from "@/features/projects/service"
import { formatShortDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { can } from "@/server/permissions"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Your projects" }

type View = "list" | "overview"

function toListItem(p: ProjectRow, now: Date): ListItem {
  const member = p.role === "member"
  const next = p.nextDue ? formatShortDate(p.nextDue, now) : null
  return {
    id: p.id,
    name: p.name,
    place: schoolLine(p.school, p.section),
    role: p.role,
    archived: p.archived,
    status: p.status,
    progress: p.progress,
    overdue: p.overdue,
    overdueText:
      p.overdue === 0 ? "None overdue" : `${p.overdue} overdue${member ? " for you" : ""}`,
    nextText: next ? (member ? `Your next: ${next}` : `Due ${next}`) : "No deadlines",
    filesText: filesLine(p.storedBytes),
    showReports: can(p.role, "report.view"),
  }
}

function toOverviewItem(p: ProjectRow, now: Date): OverviewItem {
  return {
    id: p.id,
    name: p.name,
    place: schoolLine(p.school, p.section),
    status: p.status,
    health: p.health,
    progress: p.progress,
    overdue: p.overdue,
    high: p.high,
    nextDue: p.nextDue,
    nextLabel: p.nextDue ? formatShortDate(p.nextDue, now) : "—",
    doneWeeks: p.doneWeeks,
    doneLabel: doneWeeksLabel(p.doneWeeks),
  }
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const me = await requireUser()
  const sp = await searchParams
  const showArchived = sp.archived === "1"
  const now = new Date()
  const all = await listMyProjects(me.id, now)
  const overviewAllowed = canSeeOverview(all)
  const view: View = sp.view === "overview" && overviewAllowed ? "overview" : "list"
  const shown = all.filter((p) => showArchived || !p.archived)
  const active = all.filter((p) => !p.archived)
  const archivedCount = all.length - active.length

  const href = (v: View, archived = showArchived) => {
    const q = new URLSearchParams()
    if (v === "overview") q.set("view", "overview")
    if (archived) q.set("archived", "1")
    const qs = q.toString()
    return qs ? `/projects?${qs}` : "/projects"
  }

  // Overview: only led/advised projects ever leave the server (never Member rows).
  const overview = view === "overview" ? overviewRows(shown) : []
  const groups =
    view === "overview"
      ? (groupBySchool(overview)?.map((g) => ({
          key: g.key,
          label: g.label,
          totals: groupTotals(g.rows),
          items: g.rows.map((p) => toOverviewItem(p, now)),
        })) ?? null)
      : null
  const listGroups = view === "list" ? groupBySchool(shown) : null

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-display">Your projects</h1>
        {all.length > 0 && !me.isDemo ? (
          <div className="flex gap-2">
            <JoinWithCodeButton />
            <NewProjectButton />
          </div>
        ) : null}
      </div>

      {overviewAllowed ? (
        <nav
          aria-label="Projects view"
          className="inline-flex self-start rounded-lg bg-muted p-1"
          data-print="hide"
        >
          {(["list", "overview"] as const).map((v) => (
            <Link
              key={v}
              href={href(v)}
              scroll={false}
              aria-current={view === v ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center justify-center rounded-md px-4 text-sm whitespace-nowrap pointer-coarse:h-10",
                view === v ? "bg-card font-medium shadow-card" : "text-muted-foreground",
              )}
            >
              {v === "list" ? "List" : "Overview"}
            </Link>
          ))}
        </nav>
      ) : null}

      {active.length === 0 && !showArchived ? (
        <EmptyState title="Start your first project.">
          {me.isDemo ? null : (
            <>
              <NewProjectButton />
              <JoinWithCodeButton variant="link" />
            </>
          )}
        </EmptyState>
      ) : view === "overview" ? (
        overview.length === 0 ? (
          <p className="text-sm text-muted-foreground">No projects to show.</p>
        ) : (
          <ProjectsOverview
            groups={groups}
            items={groups ? [] : overview.map((p) => toOverviewItem(p, now))}
          />
        )
      ) : listGroups ? (
        <div className="flex flex-col gap-6">
          {listGroups.map((g) => (
            <section key={g.key} className="flex flex-col gap-3" aria-label={g.label}>
              <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className="min-w-0 truncate text-lead font-semibold" title={g.label}>
                  {g.label}
                </span>
                <span className="text-sm text-muted-foreground">{groupTotals(g.rows)}</span>
              </h2>
              <ProjectList items={g.rows.map((p) => toListItem(p, now))} />
            </section>
          ))}
        </div>
      ) : (
        <ProjectList items={shown.map((p) => toListItem(p, now))} />
      )}

      {archivedCount > 0 ? (
        <Link
          href={href(view, !showArchived)}
          className="inline-flex min-h-11 items-center self-start text-sm text-primary underline-offset-4 hover:underline"
          scroll={false}
        >
          {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
        </Link>
      ) : null}
    </div>
  )
}

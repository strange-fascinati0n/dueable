import { CalendarClock } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { EmptyState } from "@/components/empty-state"
import { ArchivedPill, RolePill } from "@/components/role-pill"
import { Card } from "@/components/ui/card"
import { AvatarStack } from "@/components/user-avatar"
import {
  JoinWithCodeButton,
  NewProjectButton,
} from "@/features/projects/components/project-buttons"
import { listMyProjects, type ProjectCard } from "@/features/projects/queries"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Your projects" }

function dueLine(p: ProjectCard) {
  if (p.dueThisWeek === 0) return "Nothing due this week"
  return `${p.dueThisWeek} ${p.dueThisWeek === 1 ? "task" : "tasks"} due this week`
}

function ProjectCardView({ p }: { p: ProjectCard }) {
  return (
    <Link href={`/p/${p.id}`} className="group rounded-xl focus-visible:outline-2">
      <Card className="flex h-full flex-col gap-4 p-4 shadow-card transition-colors duration-150 group-hover:border-primary/40">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-lead font-semibold" title={p.name}>
            {p.name}
          </h2>
          <div className="flex shrink-0 gap-1">
            {p.archived ? <ArchivedPill /> : null}
            <RolePill role={p.role} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          {p.progress === null ? (
            <p className="text-sm text-muted-foreground">No tasks yet</p>
          ) : (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Progress</span>
                <span className="tabular font-medium">{p.progress}%</span>
              </div>
              <div
                className="h-2 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={p.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progress"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${p.progress}%` }}
                />
              </div>
            </>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-3">
          <AvatarStack people={p.people} />
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarClock className="size-4" strokeWidth={1.5} aria-hidden />
            {dueLine(p)}
          </span>
        </div>
      </Card>
    </Link>
  )
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const me = await requireUser()
  const sp = await searchParams
  const showArchived = sp.archived === "1"
  const all = await listMyProjects(me.id)
  const active = all.filter((p) => !p.archived)
  const archived = all.filter((p) => p.archived)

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

      {active.length === 0 && !showArchived ? (
        <EmptyState title="Start your first project.">
          {me.isDemo ? null : (
            <>
              <NewProjectButton />
              <JoinWithCodeButton variant="link" />
            </>
          )}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {active.map((p) => (
            <ProjectCardView key={p.id} p={p} />
          ))}
        </div>
      )}

      {archived.length > 0 ? (
        <div className="flex flex-col gap-4">
          <Link
            href={showArchived ? "/projects" : "/projects?archived=1"}
            className="self-start text-sm text-primary underline-offset-4 hover:underline"
            scroll={false}
          >
            {showArchived ? "Hide archived" : "Show archived"}
          </Link>
          {showArchived ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {archived.map((p) => (
                <ProjectCardView key={p.id} p={p} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

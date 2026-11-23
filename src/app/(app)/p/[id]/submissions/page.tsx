import { ChevronRight } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AreaHeader } from "@/components/shell/area-header"
import { EmptyState } from "@/components/empty-state"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { NewDeliverableButton } from "@/features/submissions/components/deliverable-form"
import { DueBadgePill, LatePill, PersonStatusPill } from "@/features/submissions/components/pills"
import { listDeliverables, type DeliverableSummary } from "@/features/submissions/queries"
import { dueBadge, memberAction } from "@/features/submissions/service"
import { listAssignable } from "@/features/tasks/queries"
import { formatDateTime } from "@/lib/format"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Deliverables" }

function Counts({ d }: { d: DeliverableSummary }) {
  return (
    <span className="tabular">
      {d.submitted} / {d.total} submitted
    </span>
  )
}

export default async function SubmissionsPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/submissions">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "deliverable.view")
  const viewer = { id: ctx.user.id, role: ctx.role }
  const showArchived = sp.archived === "1" && ctx.role !== "member"
  const readOnly = Boolean(ctx.project.archivedAt)
  const [items, people, archivedItems] = await Promise.all([
    listDeliverables(id, viewer, { archived: showArchived }),
    listAssignable(id),
    ctx.role !== "member" ? listDeliverables(id, viewer, { archived: true }) : Promise.resolve([]),
  ])
  const now = new Date()
  const canCreate = can(ctx.role, "deliverable.create") && !readOnly
  const base = `/p/${id}/submissions`

  if (ctx.role === "member") {
    const mine = items.filter((d) => d.assignedToMe || d.myStatus)
    return (
      <div className="flex flex-col gap-6">
        <AreaHeader projectId={id} area="work" role={ctx.role} active="deliverables" />
        {mine.length === 0 ? (
          <EmptyState title="Nothing to submit yet." illustration={false} />
        ) : (
          <ul className="flex flex-col gap-3">
            {mine.map((d) => {
              const status = d.myStatus ?? "not_submitted"
              const action = memberAction(status)
              return (
                <li key={d.id}>
                  <Card className="flex flex-col gap-3 p-4 shadow-card sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <Link
                        href={`${base}/${d.id}`}
                        className="truncate font-semibold hover:underline"
                        title={d.title}
                      >
                        {d.title}
                      </Link>
                      <span className="text-sm text-muted-foreground">
                        Due {formatDateTime(d.dueAt)}
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        <PersonStatusPill status={status} mine />
                        {d.myLate ? <LatePill /> : null}
                      </span>
                    </div>
                    <Button
                      asChild
                      variant={action === "View" || readOnly ? "outline" : "default"}
                      className="sm:self-center"
                    >
                      <Link href={`${base}/${d.id}`}>{readOnly ? "View" : action}</Link>
                    </Button>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <AreaHeader
        projectId={id}
        area="work"
        role={ctx.role}
        active="deliverables"
        actions={
          canCreate && !showArchived ? (
            <NewDeliverableButton projectId={id} people={people} defaultOpen={sp.new === "1"} />
          ) : null
        }
      />
      {showArchived ? <h2 className="text-title">Archived deliverables</h2> : null}

      {items.length === 0 ? (
        showArchived ? (
          <p className="text-muted-foreground">No archived deliverables.</p>
        ) : canCreate ? (
          <EmptyState title="Collect drafts and files from your group.">
            <NewDeliverableButton
              projectId={id}
              people={people}
              label="Create your first deliverable"
            />
          </EmptyState>
        ) : (
          <EmptyState title="No deliverables yet." illustration={false} />
        )
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border bg-card shadow-card md:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Deliverable</th>
                  <th className="w-[36%] px-4 py-2 font-medium">Due</th>
                  <th className="w-36 px-4 py-2 font-medium">Submitted</th>
                  <th className="w-28 px-4 py-2 font-medium">To review</th>
                </tr>
              </thead>
              <tbody>
                {items.map((d) => (
                  <tr key={d.id} className="border-b last:border-0 hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <Link
                        href={`${base}/${d.id}`}
                        className="block truncate font-medium hover:underline"
                        title={d.title}
                      >
                        {d.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap items-center gap-2">
                        <span>{formatDateTime(d.dueAt)}</span>
                        <DueBadgePill badge={dueBadge(d.dueAt, now)} />
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Counts d={d} />
                    </td>
                    <td className="px-4 py-3">
                      {d.toReview > 0 ? (
                        <StatusPill tone="accent" className="tabular">
                          {d.toReview}
                        </StatusPill>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((d) => (
              <li key={d.id}>
                <Link href={`${base}/${d.id}`}>
                  <Card className="flex flex-row items-center gap-3 p-4 shadow-card">
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="truncate font-semibold" title={d.title}>
                        {d.title}
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                        {formatDateTime(d.dueAt)}
                        <DueBadgePill badge={dueBadge(d.dueAt, now)} />
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        <Counts d={d} />
                        {d.toReview > 0 ? (
                          <StatusPill tone="accent">{d.toReview} to review</StatusPill>
                        ) : null}
                      </span>
                    </div>
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {archivedItems.length > 0 || showArchived ? (
        <Link
          href={showArchived ? base : `${base}?archived=1`}
          className="self-start text-sm text-primary underline-offset-4 hover:underline"
        >
          {showArchived ? "Back to deliverables" : "Archived"}
        </Link>
      ) : null}
    </div>
  )
}

import { ArrowLeft, CircleCheck, RotateCcw } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { StatusPill } from "@/components/status-pill"
import { UserAvatar } from "@/components/user-avatar"
import { Card } from "@/components/ui/card"
import { EditDeliverableButtons } from "@/features/submissions/components/deliverable-form"
import { DueBadgePill, LatePill, PersonStatusPill } from "@/features/submissions/components/pills"
import { VersionPreview } from "@/features/submissions/components/preview"
import { ReviewPanel } from "@/features/submissions/components/review-panel"
import { SubmitForm } from "@/features/submissions/components/submit-form"
import { VersionList } from "@/features/submissions/components/version-list"
import {
  getDeliverable,
  getSubmissionThread,
  listPeople,
  selectedAssigneeIds,
  type Person,
} from "@/features/submissions/queries"
import { APPROVED_LOCKED, checkSubmit, counts, dueBadge } from "@/features/submissions/service"
import { listAssignable } from "@/features/tasks/queries"
import { formatDate, formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Deliverable" }

function Header({
  title,
  dueAt,
  instructions,
  extra,
  actions,
}: {
  title: string
  dueAt: Date
  instructions: string | null
  extra?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 text-title break-words">{title}</h1>
        {actions}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        Due {formatDateTime(dueAt)}
        <DueBadgePill badge={dueBadge(dueAt, new Date())} />
        {extra}
      </p>
      {instructions ? (
        <details className="group rounded-md text-sm" open>
          <summary className="cursor-pointer text-muted-foreground select-none">
            Instructions
          </summary>
          <p className="mt-1 break-words whitespace-pre-wrap">{instructions}</p>
        </details>
      ) : null}
    </header>
  )
}

function firstName(name: string) {
  return name.split(" ")[0] || name
}

export default async function DeliverablePage({
  params,
  searchParams,
}: PageProps<"/p/[id]/submissions/[deliverableId]">) {
  const { id, deliverableId } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "deliverable.view")
  const d = /^[0-9a-f-]{36}$/.test(deliverableId) ? await getDeliverable(id, deliverableId) : null
  if (!d) notFound()
  const viewer = { id: ctx.user.id, role: ctx.role }
  const readOnly = Boolean(ctx.project.archivedAt) || Boolean(d.archivedAt)
  const people = await listPeople(d)
  const me = people.find((p) => p.userId === viewer.id && !p.former) ?? null
  const reviewer = can(ctx.role, "submission.viewAll")
  const base = `/p/${id}/submissions`

  // --- Member view (or anyone who isn't a reviewer) --------------------------------------
  if (!reviewer) {
    if (!me && !people.some((p) => p.userId === viewer.id)) notFound()
    const thread = await getSubmissionThread(d, viewer.id, viewer)
    const mePerson = people.find((p) => p.userId === viewer.id)!
    return (
      <div className="flex max-w-3xl flex-col gap-6">
        <BackLink href={base} />
        <Header
          title={d.title}
          dueAt={d.dueAt}
          instructions={d.instructions}
          extra={
            <>
              <PersonStatusPill status={mePerson.status} mine />
              {mePerson.late ? <LatePill /> : null}
            </>
          }
        />
        <MySubmission thread={thread} deliverableId={d.id} canSubmit={Boolean(me) && !readOnly} />
      </div>
    )
  }

  // --- Leader / Adviser view -------------------------------------------------------------
  const personId = typeof sp.person === "string" ? sp.person : null
  const selected = personId ? (people.find((p) => p.userId === personId) ?? null) : null
  const thread = selected ? await getSubmissionThread(d, selected.userId, viewer) : null
  const c = counts(people.filter((p) => !p.former).map((p) => p.status))
  const canEdit = can(ctx.role, "deliverable.edit") && !readOnly
  const editPeople = canEdit ? await listAssignable(id) : []
  const assigneeIds = canEdit && d.assignMode === "selected" ? await selectedAssigneeIds(d.id) : []
  const latest = thread?.versions[0] ?? null

  return (
    <div className="flex flex-col gap-6">
      <div className={cn(selected && "hidden md:block")}>
        <BackLink href={base} />
      </div>
      <div className={cn(selected && "hidden md:block")}>
        <Header
          title={d.title}
          dueAt={d.dueAt}
          instructions={d.instructions}
          extra={
            <span className="tabular">
              · {c.submitted} / {c.total} submitted
            </span>
          }
          actions={
            canEdit ? (
              <EditDeliverableButtons
                projectId={id}
                people={editPeople}
                existing={{
                  id: d.id,
                  title: d.title,
                  instructions: d.instructions,
                  dueAt: d.dueAt,
                  assignMode: d.assignMode,
                  assigneeIds,
                }}
              />
            ) : null
          }
        />
      </div>

      <div className="grid gap-6 md:grid-cols-[260px_1fr] lg:grid-cols-[260px_1fr_320px]">
        <nav
          aria-label="People"
          className={cn("flex flex-col gap-1", selected && "hidden md:flex")}
        >
          {people.length === 0 ? (
            <p className="text-sm text-muted-foreground">No one is assigned.</p>
          ) : null}
          {people.map((p) => (
            <PersonRow
              key={p.userId}
              p={p}
              href={`?person=${p.userId}`}
              active={p.userId === selected?.userId}
            />
          ))}
        </nav>

        {selected ? (
          <>
            <section className="flex min-w-0 flex-col gap-4">
              <Link
                href={`${base}/${d.id}`}
                className="inline-flex min-h-11 items-center gap-1 self-start text-sm text-muted-foreground md:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden /> All people
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <UserAvatar name={selected.name} image={selected.image} />
                <span className="min-w-0 truncate font-semibold" title={selected.name}>
                  {selected.name}
                </span>
                {selected.former ? <StatusPill>Former member</StatusPill> : null}
                <PersonStatusPill status={selected.status} />
                {selected.late ? <LatePill /> : null}
              </div>
              {latest ? (
                <VersionPreview v={latest} />
              ) : (
                <Card className="p-6 text-muted-foreground shadow-card">
                  {firstName(selected.name)} hasn&apos;t submitted yet.
                </Card>
              )}
              {selected.userId === viewer.id && me && !readOnly ? (
                <Card className="p-4 shadow-card">
                  <SubmitOrLocked
                    status={thread?.status ?? null}
                    deliverableId={d.id}
                    versionCount={thread?.versions.length ?? 0}
                  />
                </Card>
              ) : null}
              <div className="lg:hidden">
                {thread && latest && !readOnly && thread.status !== "approved" ? (
                  <ReviewPanel
                    submissionId={thread.submissionId}
                    versionId={latest.id}
                    versionNumber={latest.versionNumber}
                  />
                ) : null}
                <div className="mt-6 pb-40 md:pb-0">
                  <VersionList versions={thread?.versions ?? []} />
                </div>
              </div>
            </section>
            <aside className="hidden flex-col gap-6 lg:flex">
              {thread && latest && !readOnly && thread.status !== "approved" ? (
                <ReviewPanel
                  submissionId={thread.submissionId}
                  versionId={latest.id}
                  versionNumber={latest.versionNumber}
                />
              ) : null}
              <VersionList versions={thread?.versions ?? []} />
            </aside>
          </>
        ) : (
          <p className="hidden text-sm text-muted-foreground md:block">
            Choose a person to see their submission.
          </p>
        )}
      </div>
    </div>
  )
}

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> Submissions
    </Link>
  )
}

function PersonRow({ p, href, active }: { p: Person; href: string; active: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex min-h-12 items-center gap-3 rounded-md px-2 py-2 hover:bg-accent",
        active && "bg-accent",
      )}
    >
      <UserAvatar name={p.name} image={p.image} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm font-medium" title={p.name}>
          {p.name}
        </span>
        <span className="flex flex-wrap gap-1">
          <PersonStatusPill status={p.status} />
          {p.late ? <LatePill /> : null}
          {p.former ? <StatusPill>Former member</StatusPill> : null}
        </span>
      </span>
    </Link>
  )
}

function SubmitOrLocked({
  status,
  deliverableId,
  versionCount,
}: {
  status: "submitted" | "needs_revision" | "approved" | null
  deliverableId: string
  versionCount: number
}) {
  const check = checkSubmit({ isAssigned: true, status })
  if (!check.ok) return <p className="text-sm text-muted-foreground">{APPROVED_LOCKED}</p>
  return <SubmitForm deliverableId={deliverableId} versionCount={versionCount} />
}

function MySubmission({
  thread,
  deliverableId,
  canSubmit,
}: {
  thread: Awaited<ReturnType<typeof getSubmissionThread>>
  deliverableId: string
  canSubmit: boolean
}) {
  const latestReview = thread?.versions.flatMap((v) => v.reviews)[0] ?? null
  return (
    <div className="flex flex-col gap-6">
      {thread?.status === "needs_revision" && latestReview ? (
        <Card className="flex flex-col gap-2 border-warning/50 bg-warning/12 p-4">
          <span className="flex items-center gap-2 font-medium text-warning">
            <RotateCcw className="size-4" aria-hidden /> Needs revision
          </span>
          <span className="text-sm text-muted-foreground">
            {latestReview.reviewerName} · {formatDate(latestReview.createdAt)}
          </span>
          {latestReview.comment ? (
            <p className="text-sm break-words whitespace-pre-wrap">{latestReview.comment}</p>
          ) : null}
        </Card>
      ) : null}
      {thread?.status === "approved" && latestReview ? (
        <Card className="flex flex-row items-center gap-2 border-success/50 bg-success/12 p-4 font-medium text-success">
          <CircleCheck className="size-5" aria-hidden />
          Approved by {latestReview.reviewerName} · {formatDate(latestReview.createdAt)}
        </Card>
      ) : null}
      {canSubmit ? (
        <Card className="p-4 shadow-card">
          <SubmitOrLocked
            status={thread?.status ?? null}
            deliverableId={deliverableId}
            versionCount={thread?.versions.length ?? 0}
          />
        </Card>
      ) : null}
      {thread?.versions[0] ? <VersionPreview v={thread.versions[0]} /> : null}
      <VersionList versions={thread?.versions ?? []} />
    </div>
  )
}

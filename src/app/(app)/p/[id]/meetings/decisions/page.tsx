import type { Metadata } from "next"
import Link from "next/link"
import { AreaHeader } from "@/components/shell/area-header"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { decisionsLog } from "@/features/meetings/queries"
import { STATUS_LABEL } from "@/features/tasks/service"
import { formatDate } from "@/lib/format"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Decisions" }

const DECISIONS_EMPTY = "No decisions yet. Decisions you record in meetings show up here."
const PAGE = 30
const MAX_SHOWN = 300

/** Calendar › Decisions: every meeting's decisions (newest first) and the tasks it produced. */
export default async function DecisionsPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings/decisions">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "meeting.view")
  const asked = Number(typeof sp.show === "string" ? sp.show : PAGE)
  const limit = Number.isInteger(asked) ? Math.min(Math.max(asked, PAGE), MAX_SHOWN) : PAGE
  const { meetings, more } = await decisionsLog(id, limit)
  const base = `/p/${id}`

  return (
    <div className="flex flex-col gap-6">
      <AreaHeader projectId={id} area="calendar" role={ctx.role} active="decisions" />

      {meetings.length === 0 ? (
        <EmptyState title={DECISIONS_EMPTY} className="rounded-xl border bg-card py-10" />
      ) : (
        <ol className="flex flex-col gap-4">
          {meetings.map((m) => (
            <li key={m.id}>
              <section
                aria-labelledby={`d-${m.id}`}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card"
              >
                <h2 id={`d-${m.id}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <Link
                    href={`${base}/meetings/${m.id}`}
                    className="min-w-0 font-semibold break-words underline-offset-4 hover:underline"
                  >
                    {m.title}
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    {formatDate(m.startsAt)}
                    {m.cancelled ? " · Cancelled" : ""}
                  </span>
                </h2>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
                  {m.decisions.map((d, i) => (
                    <li key={i} className="break-words">
                      {d}
                    </li>
                  ))}
                </ul>
                {m.tasks.length ? (
                  <div className="flex flex-col gap-1 border-t pt-3 text-sm">
                    <span className="text-muted-foreground">Action items:</span>
                    <ul className="flex flex-col gap-0.5">
                      {m.tasks.map((t) => (
                        <li key={t.number}>
                          <Link
                            href={`${base}/tasks?task=${t.number}`}
                            className="inline-flex min-h-11 items-center break-words underline-offset-4 hover:underline sm:min-h-0"
                          >
                            #{t.number} {t.title} · {t.assigneeName ?? "Unassigned"} ·{" "}
                            {STATUS_LABEL[t.status]}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            </li>
          ))}
        </ol>
      )}

      {more && limit < MAX_SHOWN ? (
        <Button asChild variant="outline" className="self-center">
          <Link href={`?show=${limit + PAGE}`} scroll={false}>
            Load more
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

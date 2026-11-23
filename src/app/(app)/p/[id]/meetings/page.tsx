import { ChevronRight, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AreaHeader } from "@/components/shell/area-header"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { CheckInButton } from "@/features/meetings/components/check-in-button"
import { AttendancePill, PhasePill, PlaceLine } from "@/features/meetings/components/meeting-bits"
import { listMeetings } from "@/features/meetings/queries"
import {
  EMPTY_LIST,
  isCheckInOpen,
  meetingPhase,
  meetingWhen,
  PAST_PAGE,
  shownStatus,
  splitMeetings,
} from "@/features/meetings/service"
import { cn } from "@/lib/utils"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Meetings" }

type Row = Awaited<ReturnType<typeof listMeetings>>[number]

export default async function MeetingsPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "meeting.view")
  const now = new Date()
  const writable = !ctx.project.archivedAt
  const canManage = writable && can(ctx.role, "meeting.manage")
  const canCheckIn = writable && can(ctx.role, "meeting.checkIn")
  const rows = await listMeetings(id, ctx.user.id)
  const { upcoming, past } = splitMeetings(rows, now)
  const pastLimit = Math.max(PAST_PAGE, Math.min(500, Number(sp.past) || PAST_PAGE))
  const shownPast = past.slice(0, pastLimit)
  const newHref = `/p/${id}/meetings/new`

  const row = (m: Row) => {
    const phase = meetingPhase(m, now)
    const mine = m.myStatus ? { status: m.myStatus } : null
    // Advisers don't count toward attendance: show theirs only when they checked in.
    const showMine =
      phase === "past" && (ctx.role !== "adviser" || mine) ? shownStatus(mine, m, now) : null
    const checkIn = canCheckIn && !m.myCheckedInAt && !m.myStatus && isCheckInOpen(m, now)
    return (
      <li key={m.id} className="flex items-center gap-2 pr-3">
        <Link
          href={`/p/${id}/meetings/${m.id}`}
          className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-4 hover:bg-accent/60"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-xs text-muted-foreground">{meetingWhen(m, now)}</span>
            <span
              className={cn(
                "font-medium break-words",
                phase === "cancelled" && "text-muted-foreground line-through",
              )}
            >
              {m.title}
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <PlaceLine location={m.location} online={Boolean(m.meetingUrl)} />
              <PhasePill phase={phase} />
              {showMine ? <AttendancePill status={showMine} /> : null}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        {checkIn ? <CheckInButton projectId={id} meetingId={m.id} /> : null}
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <AreaHeader
        projectId={id}
        area="calendar"
        role={ctx.role}
        active="meetings"
        actions={
          canManage ? (
            <Button asChild>
              <Link href={newHref}>
                <Plus aria-hidden /> Schedule meeting
              </Link>
            </Button>
          ) : null
        }
      />

      {rows.length === 0 ? (
        <EmptyState title={EMPTY_LIST} className="rounded-xl border bg-card py-10">
          {canManage ? (
            <Button asChild>
              <Link href={newHref}>
                <Plus aria-hidden /> Schedule meeting
              </Link>
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="upcoming-h">
            <h2 id="upcoming-h" className="text-title">
              Upcoming
            </h2>
            {upcoming.length ? (
              <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-card">
                {upcoming.map(row)}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No upcoming meetings.</p>
            )}
          </section>
          {past.length ? (
            <section className="flex flex-col gap-3" aria-labelledby="past-h">
              <h2 id="past-h" className="text-title">
                Past
              </h2>
              <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-card">
                {shownPast.map(row)}
              </ul>
              {past.length > shownPast.length ? (
                <Button asChild variant="outline" className="self-start">
                  <Link href={`/p/${id}/meetings?past=${pastLimit + PAST_PAGE}`} scroll={false}>
                    Show more
                  </Link>
                </Button>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

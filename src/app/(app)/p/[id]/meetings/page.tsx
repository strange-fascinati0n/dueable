import { CalendarPlus, ChevronRight, CircleDashed } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AreaHeader } from "@/components/shell/area-header"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { CheckInButton } from "@/features/meetings/components/check-in-button"
import { AttendancePill, PhasePill, PlaceLine } from "@/features/meetings/components/meeting-bits"
import { NoticeChip, ProposalChip } from "@/features/meetings/components/proposal-bits"
import { listMeetings } from "@/features/meetings/queries"
import {
  listProposals,
  type ListedProposal,
  noticeUsers,
  proposalPeople,
} from "@/features/meetings/proposal-queries"
import {
  activeOptions,
  futureOptions,
  noticeRowChip,
  optionsRangeText,
  proposalRowChip,
  proposalState,
} from "@/features/meetings/proposals"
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

const LIST = "flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-card"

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
  const [rows, proposals, people] = await Promise.all([
    listMeetings(id, ctx.user.id),
    listProposals(id),
    proposalPeople(id),
  ])
  const { upcoming, past } = splitMeetings(rows, now)
  // Notice chips: Leaders see counts, a Member sees their own; never reasons on this page.
  const notices =
    ctx.role === "adviser"
      ? []
      : await noticeUsers(upcoming.filter((m) => !m.cancelledAt).map((m) => m.id))

  const withState = proposals.map((p) => ({ p, state: proposalState(p, p.options, now) }))
  const proposed = withState
    .filter((x) => x.state === "open")
    .sort(
      (a, b) =>
        futureOptions(a.p.options, now)[0].startsAt.getTime() -
        futureOptions(b.p.options, now)[0].startsAt.getTime(),
    )
  const lastStart = (p: ListedProposal) => activeOptions(p.options).at(-1)?.startsAt ?? p.createdAt
  type PastEntry =
    { kind: "meeting"; m: Row; at: number } | { kind: "proposal"; p: ListedProposal; at: number }
  const pastEntries: PastEntry[] = [
    ...past.map((m) => ({ kind: "meeting" as const, m, at: m.startsAt.getTime() })),
    ...withState
      .filter((x) => x.state === "expired")
      .map((x) => ({ kind: "proposal" as const, p: x.p, at: lastStart(x.p).getTime() })),
  ].sort((a, b) => b.at - a.at)
  const pastLimit = Math.max(PAST_PAGE, Math.min(500, Number(sp.past) || PAST_PAGE))
  const shownPast = pastEntries.slice(0, pastLimit)
  const newHref = `/p/${id}/meetings/new`
  const proposeHref = `/p/${id}/meetings/propose`

  const buttons = canManage ? (
    <>
      <Button asChild variant="outline">
        <Link href={proposeHref}>
          <CircleDashed aria-hidden /> Propose times
        </Link>
      </Button>
      <Button asChild>
        <Link href={newHref}>
          <CalendarPlus aria-hidden /> Set official
        </Link>
      </Button>
    </>
  ) : null

  const meetingRow = (m: Row) => {
    const phase = meetingPhase(m, now)
    const mine = m.myStatus ? { status: m.myStatus } : null
    // Advisers don't count toward attendance: show theirs only when they checked in.
    const showMine =
      phase === "past" && (ctx.role !== "adviser" || mine) ? shownStatus(mine, m, now) : null
    const checkIn = canCheckIn && !m.myCheckedInAt && !m.myStatus && isCheckInOpen(m, now)
    const notice =
      phase === "upcoming"
        ? noticeRowChip({
            role: ctx.role,
            viewerId: ctx.user.id,
            noticeUserIds: notices.filter((n) => n.meetingId === m.id).map((n) => n.userId),
          })
        : null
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
              {notice ? <NoticeChip text={notice} /> : null}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
        {checkIn ? <CheckInButton projectId={id} meetingId={m.id} /> : null}
      </li>
    )
  }

  const proposalRow = (p: ListedProposal) => {
    const state = proposalState(p, p.options, now)
    const chip = proposalRowChip({
      role: ctx.role,
      viewerId: ctx.user.id,
      state,
      futureIds: futureOptions(p.options, now).map((o) => o.id),
      people,
      answers: p.answers,
    })
    return (
      <li key={p.id}>
        <Link
          href={`/p/${id}/meetings/proposals/${p.id}`}
          className="flex min-h-16 min-w-0 items-center gap-3 py-3 pr-3 pl-4 hover:bg-accent/60"
        >
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            {state === "open" ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CircleDashed className="size-3.5 shrink-0" aria-hidden /> Proposed
              </span>
            ) : null}
            <span className="font-medium break-words">{p.title}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{optionsRangeText(activeOptions(p.options), now)}</span>
              {chip ? <ProposalChip chip={chip} /> : null}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </li>
    )
  }

  const empty = rows.length === 0 && proposals.length === 0

  return (
    <div className="flex flex-col gap-8">
      <AreaHeader
        projectId={id}
        area="calendar"
        role={ctx.role}
        active="meetings"
        actions={buttons}
      />

      {empty ? (
        <EmptyState title={EMPTY_LIST} className="rounded-xl border bg-card py-10">
          {buttons ? <div className="flex flex-wrap justify-center gap-2">{buttons}</div> : null}
        </EmptyState>
      ) : (
        <>
          {proposed.length ? (
            <section className="flex flex-col gap-3" aria-labelledby="proposed-h">
              <h2 id="proposed-h" className="text-title">
                Proposed
              </h2>
              <ul className={LIST}>{proposed.map((x) => proposalRow(x.p))}</ul>
            </section>
          ) : null}
          <section className="flex flex-col gap-3" aria-labelledby="upcoming-h">
            <h2 id="upcoming-h" className="text-title">
              Upcoming
            </h2>
            {upcoming.length ? (
              <ul className={LIST}>{upcoming.map(meetingRow)}</ul>
            ) : (
              <p className="text-sm text-muted-foreground">No upcoming meetings.</p>
            )}
          </section>
          {pastEntries.length ? (
            <section className="flex flex-col gap-3" aria-labelledby="past-h">
              <h2 id="past-h" className="text-title">
                Past
              </h2>
              <ul className={LIST}>
                {shownPast.map((e) => (e.kind === "meeting" ? meetingRow(e.m) : proposalRow(e.p)))}
              </ul>
              {pastEntries.length > shownPast.length ? (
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

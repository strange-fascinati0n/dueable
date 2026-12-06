import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { GoogleMeetingActions } from "@/features/google-calendar/components/google-meeting-actions"
import { googleFormOption, isConnected } from "@/features/google-calendar/queries"
import { CantAttend } from "@/features/meetings/components/cant-attend"
import { formatDateTime } from "@/lib/format"
import { MeetingDetail } from "@/features/meetings/components/meeting-detail"
import { MeetingForm } from "@/features/meetings/components/meeting-form"
import {
  attendanceRows,
  getMeeting,
  listActionItems,
  listDecisions,
  projectMemberships,
} from "@/features/meetings/queries"
import { activeNotices, myNotice, proposalForMeeting } from "@/features/meetings/proposal-queries"
import { noticeError } from "@/features/meetings/proposals"
import {
  attendancePeople,
  canCorrectAttendance,
  checkInLine,
  googleOtherLeaderNote,
  manilaFormTimes,
  meetingPhase,
} from "@/features/meetings/service"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Meeting" }

/** Meeting page; `?edit=1` shows the form to Leaders of writable projects. */
export default async function MeetingPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings/[meetingId]">) {
  const { id, meetingId } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "meeting.view")
  if (!z.uuid().safeParse(meetingId).success) notFound()
  const m = await getMeeting(id, meetingId)
  if (!m) notFound()
  const now = new Date()
  const writable = !ctx.project.archivedAt
  const canManage = writable && can(ctx.role, "meeting.manage")
  const phase = meetingPhase(m, now)

  if (sp.edit === "1" && canManage && phase !== "cancelled") {
    const google = await googleFormOption(ctx.user, m)
    return (
      <MeetingForm
        projectId={id}
        meetingId={m.id}
        cancelHref={`/p/${id}/meetings/${m.id}`}
        google={google}
        initial={{
          title: m.title,
          ...manilaFormTimes(m),
          location: m.location ?? "",
          meetingUrl: m.meetingUrl ?? "",
          agenda: m.agenda,
        }}
      />
    )
  }

  const isLeader = can(ctx.role, "meeting.manage")
  const mayNotify = can(ctx.role, "meeting.cantAttend") && phase !== "cancelled"
  const [memberships, rows, items, notes, mine0, source, decisions] = await Promise.all([
    projectMemberships(id),
    attendanceRows(m.id),
    listActionItems(m.id),
    // Reasons: Leaders see everyone's; others only their own (below).
    isLeader ? activeNotices(m.id) : Promise.resolve([]),
    mayNotify ? myNotice(m.id, ctx.user.id) : Promise.resolve(null),
    isLeader ? proposalForMeeting(id, m.id) : Promise.resolve(null),
    listDecisions(m.id),
  ])
  const myReason = mine0 && !mine0.withdrawnAt ? mine0.reason : null
  const noticeEditable = writable && !noticeError({ role: ctx.role, meeting: m, now }) && mayNotify
  const people = attendancePeople(m, memberships, rows, now)
  const names = new Map<string, { name: string; image: string | null }>()
  for (const r of memberships) names.set(r.userId, { name: r.name, image: r.image })
  for (const r of rows) names.set(r.userId, { name: r.name, image: r.image })
  const mine = rows.find((r) => r.userId === ctx.user.id) ?? null
  const canCheckIn = writable && can(ctx.role, "meeting.checkIn")
  const assignable = memberships
    .filter((r) => !r.removedAt && r.role !== "adviser")
    .map((r) => ({ userId: r.userId, name: r.name }))
    .sort((a, b) => a.name.localeCompare(b.name))

  // Google: the owner gets retry / "Open in Google Calendar"; other Leaders get a note.
  const isOwner = m.googleOwnerId === ctx.user.id
  const ownerConnected = isOwner && canManage ? await isConnected(ctx.user.id) : false
  const googleNote =
    canManage && m.googleOwnerId && !isOwner && phase !== "cancelled"
      ? googleOtherLeaderNote(m.googleOwnerName ?? "another Leader")
      : null

  return (
    <MeetingDetail
      projectId={id}
      printLine={`Meeting · As of ${formatDateTime(now)}`}
      printTitle={ctx.project.name}
      m={m}
      phase={phase}
      now={now}
      canManage={canManage}
      canExtract={
        canManage && can(ctx.role, "copilot.extract") && can(ctx.role, "meeting.decisions")
      }
      decisions={decisions}
      canDecide={writable && can(ctx.role, "meeting.decisions")}
      canCorrect={canManage && canCorrectAttendance(m, now)}
      checkIn={checkInLine(m, mine, now, canCheckIn)}
      people={people}
      rows={rows}
      names={names}
      items={items}
      assignable={assignable}
      googleNote={googleNote}
      leaderNotes={isLeader ? new Map(notes.map((n) => [n.userId, n.reason])) : undefined}
      proposalHref={source ? `/p/${id}/meetings/proposals/${source.id}` : null}
      notice={
        mayNotify && (noticeEditable || myReason) ? (
          <CantAttend projectId={id} meetingId={m.id} reason={myReason} editable={noticeEditable} />
        ) : null
      }
      googleSlot={
        isOwner && canManage && phase !== "cancelled" ? (
          <GoogleMeetingActions
            projectId={id}
            meetingId={m.id}
            eventLink={m.googleEventLink}
            needsLink={!m.meetingUrl}
            connected={ownerConnected}
          />
        ) : null
      }
    />
  )
}

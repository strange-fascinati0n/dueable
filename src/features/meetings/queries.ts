import { and, asc, eq, gt, gte, inArray, isNull, lt } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { personName, personImage } from "@/server/db/person"
import {
  meeting,
  meetingActionItem,
  meetingAttendance,
  projectMember,
  task,
  user,
} from "@/server/db/schema"
import type { Membership, RateMeeting } from "./service"

const owner = alias(user, "google_owner")
const assignee = alias(user, "assignee")

export type MeetingRow = {
  id: string
  title: string
  startsAt: Date
  endsAt: Date
  location: string | null
  meetingUrl: string | null
  cancelledAt: Date | null
}

const listCols = {
  id: meeting.id,
  title: meeting.title,
  startsAt: meeting.startsAt,
  endsAt: meeting.endsAt,
  location: meeting.location,
  meetingUrl: meeting.meetingUrl,
  cancelledAt: meeting.cancelledAt,
}

/** All of a project's meetings (cancelled included, archived not), with the viewer's own row. */
export async function listMeetings(projectId: string, viewerId: string) {
  const rows = await db
    .select({
      ...listCols,
      myStatus: meetingAttendance.status,
      myCheckedInAt: meetingAttendance.checkedInAt,
    })
    .from(meeting)
    .leftJoin(
      meetingAttendance,
      and(eq(meetingAttendance.meetingId, meeting.id), eq(meetingAttendance.userId, viewerId)),
    )
    .where(and(eq(meeting.projectId, projectId), isNull(meeting.archivedAt)))
    .orderBy(asc(meeting.startsAt))
  return rows
}

/** One meeting (scoped to the project, not archived) with the Google owner's name. */
export async function getMeeting(projectId: string, meetingId: string) {
  const [row] = await db
    .select({ meeting, googleOwnerName: personName(owner) })
    .from(meeting)
    .leftJoin(owner, eq(owner.id, meeting.googleOwnerId))
    .where(
      and(eq(meeting.id, meetingId), eq(meeting.projectId, projectId), isNull(meeting.archivedAt)),
    )
  return row ? { ...row.meeting, googleOwnerName: row.googleOwnerName } : null
}

/** Every membership row of the project (removed included) with names, for attendance lists. */
export async function projectMemberships(projectId: string) {
  return db
    .select({
      userId: projectMember.userId,
      role: projectMember.role,
      joinedAt: projectMember.joinedAt,
      removedAt: projectMember.removedAt,
      name: personName(user),
      image: personImage(user),
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(eq(projectMember.projectId, projectId))
}

export async function attendanceRows(meetingId: string) {
  return db
    .select({
      userId: meetingAttendance.userId,
      status: meetingAttendance.status,
      checkedInAt: meetingAttendance.checkedInAt,
      markedById: meetingAttendance.markedById,
      name: personName(user),
      image: personImage(user),
    })
    .from(meetingAttendance)
    .innerJoin(user, eq(user.id, meetingAttendance.userId))
    .where(eq(meetingAttendance.meetingId, meetingId))
}

export async function listActionItems(meetingId: string) {
  return db
    .select({
      id: meetingActionItem.id,
      text: meetingActionItem.text,
      assigneeId: meetingActionItem.assigneeId,
      assigneeName: personName(assignee),
      dueDate: meetingActionItem.dueDate,
      taskId: meetingActionItem.taskId,
      taskNumber: task.number,
    })
    .from(meetingActionItem)
    .leftJoin(assignee, eq(assignee.id, meetingActionItem.assigneeId))
    .leftJoin(task, eq(task.id, meetingActionItem.taskId))
    .where(and(eq(meetingActionItem.meetingId, meetingId), isNull(meetingActionItem.archivedAt)))
    .orderBy(asc(meetingActionItem.position), asc(meetingActionItem.createdAt))
}

/** The next meeting that hasn't ended (not cancelled) within [now, until). */
export async function nextMeeting(projectId: string, now: Date, until: Date) {
  const [row] = await db
    .select(listCols)
    .from(meeting)
    .where(
      and(
        eq(meeting.projectId, projectId),
        isNull(meeting.archivedAt),
        isNull(meeting.cancelledAt),
        gt(meeting.endsAt, now),
        lt(meeting.startsAt, until),
      ),
    )
    .orderBy(asc(meeting.startsAt))
    .limit(1)
  return row ?? null
}

/** Meetings starting in [from, to) for the calendar (cancelled hidden). */
export async function calendarMeetings(projectId: string, from: Date, to: Date) {
  return db
    .select(listCols)
    .from(meeting)
    .where(
      and(
        eq(meeting.projectId, projectId),
        isNull(meeting.archivedAt),
        isNull(meeting.cancelledAt),
        gte(meeting.startsAt, from),
        lt(meeting.startsAt, to),
      ),
    )
    .orderBy(asc(meeting.startsAt))
}

/** Raw inputs for attendance rates (Insights and Reports share this). */
export async function loadAttendanceData(projectId: string): Promise<{
  meetings: RateMeeting[]
  memberships: Membership[]
  rows: { meetingId: string; userId: string; status: "present" | "late" | "excused" }[]
}> {
  const [meetings, memberships] = await Promise.all([
    db
      .select({
        id: meeting.id,
        startsAt: meeting.startsAt,
        endsAt: meeting.endsAt,
        cancelledAt: meeting.cancelledAt,
        archivedAt: meeting.archivedAt,
      })
      .from(meeting)
      .where(and(eq(meeting.projectId, projectId), isNull(meeting.archivedAt))),
    db
      .select({
        userId: projectMember.userId,
        role: projectMember.role,
        joinedAt: projectMember.joinedAt,
        removedAt: projectMember.removedAt,
      })
      .from(projectMember)
      .where(eq(projectMember.projectId, projectId)),
  ])
  const ids = meetings.map((m) => m.id)
  const rows = ids.length
    ? await db
        .select({
          meetingId: meetingAttendance.meetingId,
          userId: meetingAttendance.userId,
          status: meetingAttendance.status,
        })
        .from(meetingAttendance)
        .where(inArray(meetingAttendance.meetingId, ids))
    : []
  return { meetings, memberships, rows }
}

/** Source meeting for "Duplicate" (pasted link only, never a Google link). */
export async function duplicateSource(projectId: string, meetingId: string) {
  const m = await getMeeting(projectId, meetingId)
  if (!m) return null
  return {
    title: m.title,
    startsAt: m.startsAt,
    endsAt: m.endsAt,
    location: m.location,
    meetingUrl: m.googleEventId || m.googleOwnerId ? null : m.meetingUrl,
    agenda: m.agenda,
  }
}

"use server"

import { and, eq, isNull, max, ne, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { isConnected } from "@/features/google-calendar/queries"
import {
  createGoogleEvent,
  syncGoogleCancel,
  syncGoogleEdit,
} from "@/features/google-calendar/sync"
import { notifyMeeting } from "@/features/notifications/notify"
import { meetingChange } from "@/features/notifications/service"
import { afterTaskCreated, assertAssignable, insertTask } from "@/features/tasks/create"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import {
  meeting,
  meetingActionItem,
  meetingAttendance,
  meetingDecision,
  meetingProposal,
  projectMember,
} from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { allOptions } from "./proposal-queries"
import {
  makeOfficialError,
  OPTION_GONE,
  PROPOSAL_CLOSED,
  PROPOSAL_NOT_FOUND,
  proposalState,
} from "./proposals"
import {
  actionItemArchiveInput,
  actionItemInput,
  actionItemRef,
  attendanceInput,
  cancelInput,
  createMeetingInput,
  decisionArchiveInput,
  decisionEditInput,
  decisionInput,
  MAX_DECISIONS_PER_MEETING,
  meetingRef,
  minutesInput,
  TOO_MANY_DECISIONS,
  updateMeetingInput,
} from "./schema"
import {
  actionItemToTask,
  ALREADY_A_TASK,
  canCorrectAttendance,
  CANCELLED_ERROR,
  CHECK_IN_CLOSED,
  checkInStatus,
  checkMeetingLink,
  cleanText,
  isCheckInOpen,
  meetingTimes,
  NOT_FOUND,
  PICK_ACTIVE_MEMBER,
} from "./service"

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
}

async function loadMeeting(projectId: string, meetingId: string) {
  const [m] = await db
    .select()
    .from(meeting)
    .where(
      and(eq(meeting.id, meetingId), eq(meeting.projectId, projectId), isNull(meeting.archivedAt)),
    )
  if (!m) throw new ActionError(NOT_FOUND)
  return m
}

type FormFields = {
  title: string
  day: string
  start: string
  end: string
  location?: string | null
  meetingUrl?: string | null
  agenda: string
}

/** Times + link checks shared by create and update. */
function checkForm(v: FormFields) {
  const times = meetingTimes(v.day, v.start, v.end)
  if (!times.ok) throw new ActionError(times.error)
  const link = checkMeetingLink(v.meetingUrl)
  if (!link.ok) throw new ActionError(link.error)
  return {
    title: v.title,
    startsAt: times.startsAt,
    endsAt: times.endsAt,
    location: cleanText(v.location),
    meetingUrl: link.url,
    agenda: v.agenda.trim(),
  }
}

/** Make official: the proposal must be open and the option active and not yet started. */
async function officialSource(projectId: string, proposalId: string, optionId?: string) {
  if (!optionId) throw new ActionError(OPTION_GONE)
  const [p] = await db
    .select()
    .from(meetingProposal)
    .where(
      and(
        eq(meetingProposal.id, proposalId),
        eq(meetingProposal.projectId, projectId),
        isNull(meetingProposal.archivedAt),
      ),
    )
  if (!p) throw new ActionError(PROPOSAL_NOT_FOUND)
  const options = await allOptions(p.id)
  const now = new Date()
  const error = makeOfficialError({
    state: proposalState(p, options, now),
    option: options.find((o) => o.id === optionId) ?? null,
    now,
  })
  if (error) throw new ActionError(error)
  return { id: p.id, optionId }
}

export async function createMeeting(
  input: unknown,
): Promise<ActionResult<{ id: string; googleFailed: boolean }>> {
  return runAction(async () => {
    const v = parse(createMeetingInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const fields = checkForm(v)
    const proposal = v.proposalId
      ? await officialSource(v.projectId, v.proposalId, v.optionId)
      : null
    // Make official: the meeting and the proposal link land together or not at all.
    const row = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(meeting)
        .values({ projectId: v.projectId, ...fields, createdById: ctx.user.id })
        .returning()
      if (proposal) {
        const linked = await tx
          .update(meetingProposal)
          .set({ meetingId: created.id, officialOptionId: proposal.optionId })
          .where(
            and(
              eq(meetingProposal.id, proposal.id),
              isNull(meetingProposal.meetingId),
              isNull(meetingProposal.withdrawnAt),
              isNull(meetingProposal.archivedAt),
            ),
          )
          .returning({ id: meetingProposal.id })
        if (!linked.length) throw new ActionError(PROPOSAL_CLOSED)
      }
      return created
    })
    // Optional Google event + Meet link on the Leader's own calendar (never for a pasted link).
    let googleFailed = false
    if (v.createGoogleMeet && !fields.meetingUrl && !ctx.user.isDemo) {
      googleFailed =
        !(await isConnected(ctx.user.id)) || !(await createGoogleEvent(row, ctx.user.id))
    }
    await notifyMeeting({
      kind: "meeting_scheduled",
      actorId: ctx.user.id,
      projectId: v.projectId,
      meeting: { id: row.id, title: fields.title, startsAt: fields.startsAt },
    })
    refresh(v.projectId)
    return { id: row.id, googleFailed }
  })
}

export async function updateMeeting(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(updateMeetingInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const before = await loadMeeting(v.projectId, v.meetingId)
    if (before.cancelledAt) throw new ActionError(CANCELLED_ERROR)
    const fields = checkForm(v)
    await db.update(meeting).set(fields).where(eq(meeting.id, before.id))
    await syncGoogleEdit(before, fields, ctx.user.id)
    const change = meetingChange(before, fields)
    if (change) {
      await notifyMeeting({
        kind: "meeting_changed",
        actorId: ctx.user.id,
        projectId: v.projectId,
        meeting: { id: before.id, title: fields.title, startsAt: fields.startsAt },
        change,
      })
    }
    refresh(v.projectId)
    return { id: before.id }
  })
}

/** Cancel (archive-like, shown struck through) or Restore (also the Undo). */
export async function setMeetingCancelled(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(cancelInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const m = await loadMeeting(v.projectId, v.meetingId)
    if (Boolean(m.cancelledAt) === v.cancelled) return
    await db
      .update(meeting)
      .set({ cancelledAt: v.cancelled ? new Date() : null })
      .where(eq(meeting.id, m.id))
    if (v.cancelled) await syncGoogleCancel(m, ctx.user.id)
    await notifyMeeting({
      kind: v.cancelled ? "meeting_cancelled" : "meeting_scheduled",
      actorId: ctx.user.id,
      projectId: v.projectId,
      meeting: { id: m.id, title: m.title, startsAt: m.startsAt },
    })
    refresh(v.projectId)
  })
}

/** "I'm here": server clock decides Present/Late; only inside the window. */
export async function checkIn(
  input: unknown,
): Promise<ActionResult<{ status: "present" | "late"; at: Date }>> {
  return runAction(async () => {
    const v = parse(meetingRef, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.checkIn")
    const m = await loadMeeting(v.projectId, v.meetingId)
    const now = new Date()
    if (!isCheckInOpen(m, now)) throw new ActionError(CHECK_IN_CLOSED)
    const status = checkInStatus(m.startsAt, now)
    const rows = await db
      .insert(meetingAttendance)
      .values({ meetingId: m.id, userId: ctx.user.id, status, checkedInAt: now })
      .onConflictDoNothing({ target: [meetingAttendance.meetingId, meetingAttendance.userId] })
      .returning({ id: meetingAttendance.id })
    refresh(v.projectId)
    if (!rows.length) {
      const [mine] = await db
        .select({ status: meetingAttendance.status, at: meetingAttendance.checkedInAt })
        .from(meetingAttendance)
        .where(
          and(eq(meetingAttendance.meetingId, m.id), eq(meetingAttendance.userId, ctx.user.id)),
        )
      if (mine?.at && mine.status !== "excused") return { status: mine.status, at: mine.at }
      throw new ActionError(CHECK_IN_CLOSED)
    }
    return { status, at: now }
  })
}

/** Leader correction after the start: Present / Late / Excused, or Absent (removes the row). */
export async function setAttendance(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(attendanceInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const m = await loadMeeting(v.projectId, v.meetingId)
    if (!canCorrectAttendance(m, new Date())) throw new ActionError(CHECK_IN_CLOSED)
    // Only people who are or were in this project (removed/deleted keep their rows).
    const [member] = await db
      .select({ id: projectMember.id })
      .from(projectMember)
      .where(and(eq(projectMember.projectId, v.projectId), eq(projectMember.userId, v.userId)))
      .limit(1)
    if (!member) throw new ActionError(NOT_FOUND)
    const where = and(eq(meetingAttendance.meetingId, m.id), eq(meetingAttendance.userId, v.userId))
    if (v.status === "absent") {
      await db.delete(meetingAttendance).where(where)
    } else {
      await db
        .insert(meetingAttendance)
        .values({ meetingId: m.id, userId: v.userId, status: v.status, markedById: ctx.user.id })
        .onConflictDoUpdate({
          target: [meetingAttendance.meetingId, meetingAttendance.userId],
          set: { status: v.status, markedById: ctx.user.id },
        })
    }
    refresh(v.projectId)
  })
}

export async function saveMinutes(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(minutesInput, input)
    await requireProjectAction(v.projectId, "meeting.manage")
    const m = await loadMeeting(v.projectId, v.meetingId)
    await db.update(meeting).set({ minutes: v.minutes.trim() }).where(eq(meeting.id, m.id))
    refresh(v.projectId)
  })
}

export async function addActionItem(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(actionItemInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const m = await loadMeeting(v.projectId, v.meetingId)
    await assertAssignable(ctx, v.assigneeId, PICK_ACTIVE_MEMBER)
    const [{ top }] = await db
      .select({ top: max(meetingActionItem.position) })
      .from(meetingActionItem)
      .where(eq(meetingActionItem.meetingId, m.id))
    const [row] = await db
      .insert(meetingActionItem)
      .values({
        meetingId: m.id,
        text: v.text,
        assigneeId: v.assigneeId,
        dueDate: v.dueDate,
        position: (top ?? -1) + 1,
      })
      .returning({ id: meetingActionItem.id })
    refresh(v.projectId)
    return { id: row.id }
  })
}

/** Remove (archive) or Undo. Items already converted to a task are locked. */
export async function setActionItemArchived(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(actionItemArchiveInput, input)
    await requireProjectAction(v.projectId, "meeting.manage")
    const m = await loadMeeting(v.projectId, v.meetingId)
    const rows = await db
      .update(meetingActionItem)
      .set({ archivedAt: v.archived ? new Date() : null })
      .where(
        and(
          eq(meetingActionItem.id, v.itemId),
          eq(meetingActionItem.meetingId, m.id),
          isNull(meetingActionItem.taskId),
        ),
      )
      .returning({ id: meetingActionItem.id })
    if (!rows.length) throw new ActionError(ALREADY_A_TASK)
    refresh(v.projectId)
  })
}

/** "Create task": same rules as createTask (number, active assignee); locks the item. */
export async function createTaskFromActionItem(
  input: unknown,
): Promise<ActionResult<{ number: number }>> {
  return runAction(async () => {
    const v = parse(actionItemRef, input)
    await requireProjectAction(v.projectId, "meeting.manage")
    const ctx = await requireProjectAction(v.projectId, "task.create")
    const m = await loadMeeting(v.projectId, v.meetingId)
    const [item] = await db
      .select()
      .from(meetingActionItem)
      .where(
        and(
          eq(meetingActionItem.id, v.itemId),
          eq(meetingActionItem.meetingId, m.id),
          isNull(meetingActionItem.archivedAt),
        ),
      )
    if (!item) throw new ActionError(NOT_FOUND)
    const active = await db
      .select({ userId: projectMember.userId })
      .from(projectMember)
      .where(
        and(
          eq(projectMember.projectId, v.projectId),
          isNull(projectMember.removedAt),
          ne(projectMember.role, "adviser"),
        ),
      )
    const mapped = actionItemToTask(item, m, new Set(active.map((a) => a.userId)), new Date())
    if (!mapped.ok) throw new ActionError(mapped.error)
    await assertAssignable(ctx, mapped.input.assigneeId, PICK_ACTIVE_MEMBER)
    const data = {
      ...mapped.input,
      priority: "medium" as const,
      status: "todo" as const,
      sourceMeetingId: m.id,
    }
    const created = await db.transaction(async (tx) => {
      const row = await insertTask(tx, ctx, data)
      const locked = await tx
        .update(meetingActionItem)
        .set({ taskId: row.id, updatedAt: sql`now()` })
        .where(and(eq(meetingActionItem.id, item.id), isNull(meetingActionItem.taskId)))
        .returning({ id: meetingActionItem.id })
      if (!locked.length) throw new ActionError(ALREADY_A_TASK)
      return row
    })
    await afterTaskCreated(ctx, created, data)
    refresh(v.projectId)
    return { number: created.number }
  })
}

// --- Decisions (Leaders) -------------------------------------------------------------------------

const DECISION_GONE = "That decision no longer exists."

/** Decisions can be recorded before, during or after a meeting, but not on a cancelled one. */
async function writableMeeting(projectId: string, meetingId: string) {
  const m = await loadMeeting(projectId, meetingId)
  if (m.cancelledAt) throw new ActionError(CANCELLED_ERROR)
  return m
}

export async function addDecision(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(decisionInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.decisions")
    const m = await writableMeeting(v.projectId, v.meetingId)
    const [{ top, count }] = await db
      .select({ top: max(meetingDecision.position), count: sql<number>`count(*)::int` })
      .from(meetingDecision)
      .where(and(eq(meetingDecision.meetingId, m.id), isNull(meetingDecision.archivedAt)))
    if (count >= MAX_DECISIONS_PER_MEETING) {
      throw new ActionError(TOO_MANY_DECISIONS)
    }
    const [row] = await db
      .insert(meetingDecision)
      .values({
        projectId: m.projectId,
        meetingId: m.id,
        text: v.text,
        position: (top ?? -1) + 1,
        createdById: ctx.user.id,
      })
      .returning({ id: meetingDecision.id })
    refresh(v.projectId)
    return { id: row.id }
  })
}

export async function editDecision(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(decisionEditInput, input)
    await requireProjectAction(v.projectId, "meeting.decisions")
    const m = await writableMeeting(v.projectId, v.meetingId)
    const rows = await db
      .update(meetingDecision)
      .set({ text: v.text })
      .where(
        and(
          eq(meetingDecision.id, v.decisionId),
          eq(meetingDecision.meetingId, m.id),
          isNull(meetingDecision.archivedAt),
        ),
      )
      .returning({ id: meetingDecision.id })
    if (!rows.length) throw new ActionError(DECISION_GONE)
    refresh(v.projectId)
  })
}

/** Remove (archive) or Undo. */
export async function setDecisionArchived(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(decisionArchiveInput, input)
    await requireProjectAction(v.projectId, "meeting.decisions")
    const m = await writableMeeting(v.projectId, v.meetingId)
    const rows = await db
      .update(meetingDecision)
      .set({ archivedAt: v.archived ? new Date() : null })
      .where(and(eq(meetingDecision.id, v.decisionId), eq(meetingDecision.meetingId, m.id)))
      .returning({ id: meetingDecision.id })
    if (!rows.length) throw new ActionError(DECISION_GONE)
    refresh(v.projectId)
  })
}

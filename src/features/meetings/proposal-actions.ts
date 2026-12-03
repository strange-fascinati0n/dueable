"use server"

import { and, eq, inArray, isNull } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { notifyCantAttend, notifyProposal } from "@/features/notifications/notify"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import {
  meeting,
  meetingAbsenceNotice,
  meetingProposal,
  meetingProposalAnswer,
  meetingProposalOption,
} from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { allOptions } from "./proposal-queries"
import {
  ALREADY_OFFICIAL,
  answerError,
  checkOptions,
  checkReason,
  diffOptions,
  noticeError,
  PROPOSAL_CLOSED,
  PROPOSAL_NOT_FOUND,
  proposalState,
} from "./proposals"
import {
  answerInput,
  createProposalInput,
  noticeInput,
  noticeWithdrawInput,
  updateProposalInput,
  withdrawProposalInput,
} from "./schema"
import { checkMeetingLink, cleanText, NOT_FOUND } from "./service"

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
}

async function loadProposal(projectId: string, proposalId: string) {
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
  return p
}

function checkLink(raw: string | null | undefined) {
  const link = checkMeetingLink(raw)
  if (!link.ok) throw new ActionError(link.error)
  return link.url
}

function checked(
  options: Parameters<typeof checkOptions>[0],
  existing: Parameters<typeof checkOptions>[1],
) {
  const r = checkOptions(options, existing, new Date())
  if (!r.ok) throw new ActionError(r.error)
  return r.options
}

export async function createProposal(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(createProposalInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const options = checked(v.options, [])
    const meetingUrl = checkLink(v.meetingUrl)
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(meetingProposal)
        .values({
          projectId: v.projectId,
          title: v.title,
          location: cleanText(v.location),
          meetingUrl,
          agenda: v.agenda.trim(),
          createdById: ctx.user.id,
        })
        .returning({ id: meetingProposal.id })
      await tx.insert(meetingProposalOption).values(
        options.map((o) => ({
          proposalId: row.id,
          startsAt: o.startsAt,
          endsAt: o.endsAt,
          position: o.position,
        })),
      )
      return row.id
    })
    await notifyProposal({
      kind: "meeting_proposed",
      actorId: ctx.user.id,
      projectId: v.projectId,
      proposal: { id, title: v.title },
    })
    refresh(v.projectId)
    return { id }
  })
}

/** Edit an open or expired proposal. A re-timed option is archived and re-added (answers cleared). */
export async function updateProposal(input: unknown): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const v = parse(updateProposalInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.manage")
    const p = await loadProposal(v.projectId, v.proposalId)
    if (p.meetingId) throw new ActionError(ALREADY_OFFICIAL)
    if (p.withdrawnAt) throw new ActionError(PROPOSAL_CLOSED)
    const existing = await allOptions(p.id)
    const options = checked(v.options, existing)
    const diff = diffOptions(existing, v.options, options)
    const meetingUrl = checkLink(v.meetingUrl)
    await db.transaction(async (tx) => {
      await tx
        .update(meetingProposal)
        .set({
          title: v.title,
          location: cleanText(v.location),
          meetingUrl,
          agenda: v.agenda.trim(),
        })
        .where(eq(meetingProposal.id, p.id))
      if (diff.archive.length) {
        await tx
          .update(meetingProposalOption)
          .set({ archivedAt: new Date() })
          .where(
            and(
              eq(meetingProposalOption.proposalId, p.id),
              inArray(meetingProposalOption.id, diff.archive),
            ),
          )
      }
      for (const k of diff.keep) {
        await tx
          .update(meetingProposalOption)
          .set({ position: k.position })
          .where(
            and(eq(meetingProposalOption.id, k.id), eq(meetingProposalOption.proposalId, p.id)),
          )
      }
      if (diff.add.length) {
        await tx
          .insert(meetingProposalOption)
          .values(diff.add.map((o) => ({ proposalId: p.id, ...o })))
      }
    })
    if (diff.timesChanged) {
      await notifyProposal({
        kind: "meeting_proposal_changed",
        actorId: ctx.user.id,
        projectId: v.projectId,
        proposal: { id: p.id, title: v.title },
      })
    }
    refresh(v.projectId)
    return { id: p.id }
  })
}

/** Withdraw (no bell) or Undo. Official proposals can't be withdrawn. */
export async function setProposalWithdrawn(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(withdrawProposalInput, input)
    await requireProjectAction(v.projectId, "meeting.manage")
    const p = await loadProposal(v.projectId, v.proposalId)
    if (p.meetingId) throw new ActionError(ALREADY_OFFICIAL)
    if (Boolean(p.withdrawnAt) === v.withdrawn) return
    await db
      .update(meetingProposal)
      .set({ withdrawnAt: v.withdrawn ? new Date() : null })
      .where(and(eq(meetingProposal.id, p.id), isNull(meetingProposal.meetingId)))
    refresh(v.projectId)
  })
}

/** Free / Busy for one option; null clears it. Only open proposals and options not yet started. */
export async function answerOption(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(answerInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.respond")
    const p = await loadProposal(v.projectId, v.proposalId)
    const options = await allOptions(p.id)
    const now = new Date()
    const option = options.find((o) => o.id === v.optionId) ?? null
    const error = answerError({
      role: ctx.role,
      state: proposalState(p, options, now),
      option,
      now,
    })
    if (error) throw new ActionError(error)
    const where = and(
      eq(meetingProposalAnswer.optionId, v.optionId),
      eq(meetingProposalAnswer.userId, ctx.user.id),
    )
    if (v.answer === null) {
      await db.delete(meetingProposalAnswer).where(where)
    } else {
      await db
        .insert(meetingProposalAnswer)
        .values({ optionId: v.optionId, userId: ctx.user.id, answer: v.answer })
        .onConflictDoUpdate({
          target: [meetingProposalAnswer.optionId, meetingProposalAnswer.userId],
          set: { answer: v.answer },
        })
    }
    refresh(v.projectId)
  })
}

// --- "I can't attend" ---------------------------------------------------------------------------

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

/** Send or change the notice (allowed until the start). Leaders get a bell when it becomes active. */
export async function sendAbsenceNotice(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(noticeInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.cantAttend")
    const m = await loadMeeting(v.projectId, v.meetingId)
    const error = noticeError({ role: ctx.role, meeting: m, now: new Date() })
    if (error) throw new ActionError(error)
    const r = checkReason(v.reason)
    if (!r.ok) throw new ActionError(r.error)
    const [before] = await db
      .select({ withdrawnAt: meetingAbsenceNotice.withdrawnAt })
      .from(meetingAbsenceNotice)
      .where(
        and(eq(meetingAbsenceNotice.meetingId, m.id), eq(meetingAbsenceNotice.userId, ctx.user.id)),
      )
    await db
      .insert(meetingAbsenceNotice)
      .values({ meetingId: m.id, userId: ctx.user.id, reason: r.reason })
      .onConflictDoUpdate({
        target: [meetingAbsenceNotice.meetingId, meetingAbsenceNotice.userId],
        set: { reason: r.reason, withdrawnAt: null },
      })
    if (!before || before.withdrawnAt) {
      await notifyCantAttend({
        actorId: ctx.user.id,
        projectId: v.projectId,
        meeting: { id: m.id, title: m.title, startsAt: m.startsAt },
      })
    }
    refresh(v.projectId)
  })
}

/** Withdraw the notice, or Undo (restores without a new bell). Until the start only. */
export async function setNoticeWithdrawn(input: unknown): Promise<ActionResult> {
  return runAction(async () => {
    const v = parse(noticeWithdrawInput, input)
    const ctx = await requireProjectAction(v.projectId, "meeting.cantAttend")
    const m = await loadMeeting(v.projectId, v.meetingId)
    const error = noticeError({ role: ctx.role, meeting: m, now: new Date() })
    if (error) throw new ActionError(error)
    await db
      .update(meetingAbsenceNotice)
      .set({ withdrawnAt: v.withdrawn ? new Date() : null })
      .where(
        and(eq(meetingAbsenceNotice.meetingId, m.id), eq(meetingAbsenceNotice.userId, ctx.user.id)),
      )
    refresh(v.projectId)
  })
}

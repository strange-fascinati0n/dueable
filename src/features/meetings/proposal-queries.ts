import { and, asc, eq, gt, gte, inArray, isNull, lt } from "drizzle-orm"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  meetingAbsenceNotice,
  meetingProposal,
  meetingProposalAnswer,
  meetingProposalOption,
  projectMember,
  user,
} from "@/server/db/schema"
import type { AnswerRow, ProposalPerson } from "./proposals"

export type ProposalOptionRow = {
  id: string
  proposalId: string
  startsAt: Date
  endsAt: Date
  position: number
}

const optionCols = {
  id: meetingProposalOption.id,
  proposalId: meetingProposalOption.proposalId,
  startsAt: meetingProposalOption.startsAt,
  endsAt: meetingProposalOption.endsAt,
  position: meetingProposalOption.position,
}

/** Active members (names) who can answer: Leaders, Members and Advisers. */
export async function proposalPeople(projectId: string): Promise<ProposalPerson[]> {
  return db
    .select({ userId: projectMember.userId, role: projectMember.role, name: personName(user) })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
}

async function activeOptionsOf(proposalIds: string[]): Promise<ProposalOptionRow[]> {
  if (!proposalIds.length) return []
  return db
    .select(optionCols)
    .from(meetingProposalOption)
    .where(
      and(
        inArray(meetingProposalOption.proposalId, proposalIds),
        isNull(meetingProposalOption.archivedAt),
      ),
    )
    .orderBy(asc(meetingProposalOption.startsAt))
}

async function answersOf(optionIds: string[]): Promise<AnswerRow[]> {
  if (!optionIds.length) return []
  return db
    .select({
      optionId: meetingProposalAnswer.optionId,
      userId: meetingProposalAnswer.userId,
      answer: meetingProposalAnswer.answer,
    })
    .from(meetingProposalAnswer)
    .where(inArray(meetingProposalAnswer.optionId, optionIds))
}

/**
 * Proposals for the Meetings list and Home: not withdrawn, not official, not archived (open or
 * expired; the caller computes the state), with active options and every answer.
 */
export async function listProposals(projectId: string) {
  const proposals = await db
    .select({
      id: meetingProposal.id,
      title: meetingProposal.title,
      location: meetingProposal.location,
      meetingUrl: meetingProposal.meetingUrl,
      meetingId: meetingProposal.meetingId,
      withdrawnAt: meetingProposal.withdrawnAt,
      createdAt: meetingProposal.createdAt,
    })
    .from(meetingProposal)
    .where(
      and(
        eq(meetingProposal.projectId, projectId),
        isNull(meetingProposal.archivedAt),
        isNull(meetingProposal.withdrawnAt),
        isNull(meetingProposal.meetingId),
      ),
    )
  const options = await activeOptionsOf(proposals.map((p) => p.id))
  const answers = await answersOf(options.map((o) => o.id))
  return proposals
    .map((p) => ({ ...p, options: options.filter((o) => o.proposalId === p.id) }))
    .map((p) => ({
      ...p,
      answers: answers.filter((a) => p.options.some((o) => o.id === a.optionId)),
    }))
}

export type ListedProposal = Awaited<ReturnType<typeof listProposals>>[number]

/** One proposal (project-scoped, any state but archived) with options, answers and the creator. */
export async function getProposal(projectId: string, proposalId: string) {
  const [row] = await db
    .select({ proposal: meetingProposal, creatorName: personName(user) })
    .from(meetingProposal)
    .innerJoin(user, eq(user.id, meetingProposal.createdById))
    .where(
      and(
        eq(meetingProposal.id, proposalId),
        eq(meetingProposal.projectId, projectId),
        isNull(meetingProposal.archivedAt),
      ),
    )
  if (!row) return null
  const options = await activeOptionsOf([row.proposal.id])
  const answers = await answersOf(options.map((o) => o.id))
  return { ...row.proposal, creatorName: row.creatorName, options, answers }
}

/** Every option of a proposal (archived included) for edits. */
export async function allOptions(proposalId: string) {
  return db
    .select({ ...optionCols, archivedAt: meetingProposalOption.archivedAt })
    .from(meetingProposalOption)
    .where(eq(meetingProposalOption.proposalId, proposalId))
}

/** Calendar: future options of open proposals starting in [from, to). */
export async function calendarProposalOptions(projectId: string, from: Date, to: Date, now: Date) {
  return db
    .select({
      id: meetingProposalOption.id,
      proposalId: meetingProposal.id,
      title: meetingProposal.title,
      startsAt: meetingProposalOption.startsAt,
    })
    .from(meetingProposalOption)
    .innerJoin(meetingProposal, eq(meetingProposal.id, meetingProposalOption.proposalId))
    .where(
      and(
        eq(meetingProposal.projectId, projectId),
        isNull(meetingProposal.archivedAt),
        isNull(meetingProposal.withdrawnAt),
        isNull(meetingProposal.meetingId),
        isNull(meetingProposalOption.archivedAt),
        gt(meetingProposalOption.startsAt, now),
        gte(meetingProposalOption.startsAt, from),
        lt(meetingProposalOption.startsAt, to),
      ),
    )
    .orderBy(asc(meetingProposalOption.startsAt))
}

/** The proposal a meeting was made official from, if any. */
export async function proposalForMeeting(projectId: string, meetingId: string) {
  const [row] = await db
    .select({ id: meetingProposal.id })
    .from(meetingProposal)
    .where(and(eq(meetingProposal.projectId, projectId), eq(meetingProposal.meetingId, meetingId)))
    .limit(1)
  return row ?? null
}

// --- "I can't attend" ---------------------------------------------------------------------------

/** Active notices of one meeting (Leaders' view only: reasons included). */
export async function activeNotices(meetingId: string) {
  return db
    .select({ userId: meetingAbsenceNotice.userId, reason: meetingAbsenceNotice.reason })
    .from(meetingAbsenceNotice)
    .where(
      and(eq(meetingAbsenceNotice.meetingId, meetingId), isNull(meetingAbsenceNotice.withdrawnAt)),
    )
}

/** The viewer's own notice (active or withdrawn). */
export async function myNotice(meetingId: string, userId: string) {
  const [row] = await db
    .select({ reason: meetingAbsenceNotice.reason, withdrawnAt: meetingAbsenceNotice.withdrawnAt })
    .from(meetingAbsenceNotice)
    .where(
      and(eq(meetingAbsenceNotice.meetingId, meetingId), eq(meetingAbsenceNotice.userId, userId)),
    )
  return row ?? null
}

/** Who has an active notice per meeting (list chips; no reasons). */
export async function noticeUsers(meetingIds: string[]) {
  if (!meetingIds.length) return []
  return db
    .select({ meetingId: meetingAbsenceNotice.meetingId, userId: meetingAbsenceNotice.userId })
    .from(meetingAbsenceNotice)
    .where(
      and(
        inArray(meetingAbsenceNotice.meetingId, meetingIds),
        isNull(meetingAbsenceNotice.withdrawnAt),
      ),
    )
}

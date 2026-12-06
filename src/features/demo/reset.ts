// Demo reset: hard-deletes and recreates the demo project's rows (synthetic data only; recorded exception
// to "archive, don't delete"). Takes `db` so the dev seed can reuse it. Never touches non-demo rows.
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { generateInviteCode } from "@/features/projects/service"
import { manilaToday } from "@/lib/format"
import type { Db } from "@/server/db"
import * as s from "@/server/db/schema"
import { buildDemoDataset, DEMO_USERS, type DemoUserKey } from "./dataset"
import { needsReset } from "./service"

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0]

async function upsertDemoUsers(tx: Tx, now: Date): Promise<Record<DemoUserKey, string>> {
  const ids = {} as Record<DemoUserKey, string>
  for (const d of DEMO_USERS) {
    const [row] = await tx
      .insert(s.user)
      .values({
        name: d.name,
        email: d.email,
        emailVerified: true,
        role: "user",
        isDemo: true,
        consentedAt: now,
      })
      .onConflictDoUpdate({
        target: s.user.email,
        set: {
          name: d.name,
          image: null,
          isDemo: true,
          role: "user",
          banned: false,
          deletedAt: null,
          consentedAt: now,
        },
      })
      .returning({ id: s.user.id })
    ids[d.key] = row.id
  }
  return ids
}

/** Delete every row hanging off the demo project, plus the demo users' notifications. */
async function clearDemoProject(tx: Tx, projectId: string, userIds: string[]) {
  const pid = [projectId]
  const taskIds = tx.select({ id: s.task.id }).from(s.task).where(eq(s.task.projectId, projectId))
  await tx.delete(s.taskChecklistItem).where(inArray(s.taskChecklistItem.taskId, taskIds))
  await tx.delete(s.taskComment).where(inArray(s.taskComment.taskId, taskIds))
  await tx.delete(s.taskLink).where(inArray(s.taskLink.taskId, taskIds))
  await tx
    .delete(s.notification)
    .where(or(inArray(s.notification.projectId, pid), inArray(s.notification.userId, userIds)))
  await tx.delete(s.notificationCheck).where(inArray(s.notificationCheck.userId, userIds))
  await tx.delete(s.chatRead).where(eq(s.chatRead.projectId, projectId))
  await tx.delete(s.chatMessage).where(eq(s.chatMessage.projectId, projectId))
  await tx.delete(s.report).where(eq(s.report.projectId, projectId))
  // Co-pilot: today's brief and dismissals point at old rows; per-day call counts stay (demo caps).
  await tx.delete(s.riskBrief).where(eq(s.riskBrief.projectId, projectId))
  await tx.delete(s.riskDismissal).where(eq(s.riskDismissal.projectId, projectId))
  // Tasks created from meeting notes reference their meeting; unlink before meetings go.
  await tx.update(s.task).set({ sourceMeetingId: null }).where(eq(s.task.projectId, projectId))
  const meetingIds = tx
    .select({ id: s.meeting.id })
    .from(s.meeting)
    .where(eq(s.meeting.projectId, projectId))
  // Proposals (answers → options → proposals) and "I can't attend" notices go before meetings.
  const proposalIds = tx
    .select({ id: s.meetingProposal.id })
    .from(s.meetingProposal)
    .where(eq(s.meetingProposal.projectId, projectId))
  const optionIds = tx
    .select({ id: s.meetingProposalOption.id })
    .from(s.meetingProposalOption)
    .where(inArray(s.meetingProposalOption.proposalId, proposalIds))
  await tx
    .delete(s.meetingProposalAnswer)
    .where(inArray(s.meetingProposalAnswer.optionId, optionIds))
  await tx
    .delete(s.meetingProposalOption)
    .where(inArray(s.meetingProposalOption.proposalId, proposalIds))
  await tx.delete(s.meetingProposal).where(eq(s.meetingProposal.projectId, projectId))
  await tx
    .delete(s.meetingAbsenceNotice)
    .where(inArray(s.meetingAbsenceNotice.meetingId, meetingIds))
  await tx.delete(s.meetingDecision).where(eq(s.meetingDecision.projectId, projectId))
  await tx.delete(s.meetingActionItem).where(inArray(s.meetingActionItem.meetingId, meetingIds))
  await tx.delete(s.meetingAttendance).where(inArray(s.meetingAttendance.meetingId, meetingIds))
  await tx.delete(s.meeting).where(eq(s.meeting.projectId, projectId))
  await tx.delete(s.milestone).where(eq(s.milestone.projectId, projectId))
  await tx.delete(s.phase).where(eq(s.phase.projectId, projectId))
  const roundIds = tx
    .select({ id: s.peerReviewRound.id })
    .from(s.peerReviewRound)
    .where(eq(s.peerReviewRound.projectId, projectId))
  await tx.delete(s.peerRating).where(inArray(s.peerRating.roundId, roundIds))
  await tx.delete(s.peerReviewRound).where(eq(s.peerReviewRound.projectId, projectId))
  const delIds = tx
    .select({ id: s.deliverable.id })
    .from(s.deliverable)
    .where(eq(s.deliverable.projectId, projectId))
  const subIds = tx
    .select({ id: s.submission.id })
    .from(s.submission)
    .where(inArray(s.submission.deliverableId, delIds))
  await tx.delete(s.submissionReview).where(inArray(s.submissionReview.submissionId, subIds))
  await tx.delete(s.submissionVersion).where(inArray(s.submissionVersion.submissionId, subIds))
  await tx.delete(s.submission).where(inArray(s.submission.deliverableId, delIds))
  await tx.delete(s.deliverableAssignee).where(inArray(s.deliverableAssignee.deliverableId, delIds))
  await tx.delete(s.deliverable).where(eq(s.deliverable.projectId, projectId))
  await tx.delete(s.task).where(eq(s.task.projectId, projectId))
  await tx.delete(s.activity).where(eq(s.activity.projectId, projectId))
  await tx.delete(s.projectMember).where(eq(s.projectMember.projectId, projectId))
  await tx.delete(s.joinAttempt).where(inArray(s.joinAttempt.userId, userIds))
}

async function uniqueInviteCode(tx: Tx) {
  for (let i = 0; i < 10; i++) {
    const code = generateInviteCode()
    const [hit] = await tx
      .select({ id: s.project.id })
      .from(s.project)
      .where(eq(s.project.inviteCode, code))
    if (!hit) return code
  }
  throw new Error("invite code space exhausted")
}

/**
 * Make sure today's demo exists (once per Manila day). Returns the shared demo account's user id.
 * Concurrent first sign-ins serialize on an advisory lock and re-check the marker.
 */
export async function ensureDemo(
  db: Db,
  now: Date = new Date(),
  opts: { force?: boolean; readOnly?: boolean } = {},
) {
  const today = manilaToday(now)
  if (!opts.force) {
    const [current] = await db
      .select({ day: s.project.demoResetDay, leader: s.user.id })
      .from(s.project)
      .innerJoin(s.user, and(eq(s.user.email, DEMO_USERS[0].email), eq(s.user.isDemo, true)))
      .where(eq(s.project.isDemo, true))
    if (current && !needsReset(current.day, now)) return current.leader
    // Read-only mode: sign in to yesterday's demo as it is (no rebuild); no demo yet → closed.
    if (opts.readOnly) {
      if (current) return current.leader
      throw new Error("demo unavailable while read-only")
    }
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('dueable_demo_reset'))`)
    const [existing] = await tx
      .select({ id: s.project.id, day: s.project.demoResetDay })
      .from(s.project)
      .where(eq(s.project.isDemo, true))
    const users = await upsertDemoUsers(tx, now)
    if (existing && !opts.force && !needsReset(existing.day, now)) return users.leader

    let projectId = existing?.id
    if (projectId) {
      await clearDemoProject(tx, projectId, Object.values(users))
    } else {
      const [row] = await tx
        .insert(s.project)
        .values({
          name: "Demo",
          template: "thesis",
          inviteCode: await uniqueInviteCode(tx),
          inviteEnabled: false,
          createdById: users.leader,
          isDemo: true,
        })
        .returning({ id: s.project.id })
      projectId = row.id
    }

    const data = buildDemoDataset({
      today,
      now,
      projectId,
      users,
      newId: () => crypto.randomUUID(),
    })
    await tx
      .update(s.project)
      .set({ ...data.project, archivedAt: null, createdById: users.leader, demoResetDay: today })
      .where(eq(s.project.id, projectId))
    await tx.insert(s.projectMember).values(data.members)
    await tx.insert(s.task).values(data.tasks)
    await tx.insert(s.taskChecklistItem).values(data.checklist)
    await tx.insert(s.taskComment).values(data.comments)
    await tx.insert(s.deliverable).values(data.deliverables)
    await tx.insert(s.submission).values(data.submissions)
    await tx.insert(s.submissionVersion).values(data.versions)
    await tx.insert(s.submissionReview).values(data.reviews)
    await tx.insert(s.phase).values(data.phases)
    await tx.insert(s.milestone).values(data.milestones)
    await tx.insert(s.peerReviewRound).values(data.rounds)
    await tx.insert(s.peerRating).values(data.ratings)
    await tx.insert(s.report).values(data.reports)
    await tx.insert(s.meeting).values(data.meetings)
    await tx.insert(s.meetingAttendance).values(data.attendance)
    await tx.insert(s.meetingActionItem).values(data.actionItems)
    await tx.insert(s.meetingDecision).values(data.decisions)
    await tx.insert(s.meetingProposal).values(data.proposals)
    await tx.insert(s.meetingProposalOption).values(data.proposalOptions)
    await tx.insert(s.meetingProposalAnswer).values(data.proposalAnswers)
    await tx.insert(s.meetingAbsenceNotice).values(data.absenceNotices)
    await tx.insert(s.activity).values(data.activity)
    for (const l of data.lastSeen) {
      await tx.update(s.user).set({ lastSeenAt: l.at }).where(eq(s.user.id, l.userId))
    }
    await tx.insert(s.notification).values(data.notifications)
    await tx.insert(s.chatMessage).values(data.chat)
    await tx.insert(s.chatRead).values(data.chatReads)
    // Today's lazy due reminders count as done, so the bell shows exactly the dataset's 3 unread.
    await tx.insert(s.notificationCheck).values({ userId: users.leader, day: today })
    await tx.update(s.user).set({ lastProjectId: projectId }).where(eq(s.user.id, users.leader))
    console.info("[demo] reset", projectId)
    return users.leader
  })
}

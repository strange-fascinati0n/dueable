// Feature seed data (dev only; called by scripts/seed.ts after assertDevDb()).
import { randomUUID } from "node:crypto"
import { and, eq, inArray, like, or } from "drizzle-orm"
import { anonymizedUser } from "../src/features/account/service"
import { ensureDemo } from "../src/features/demo/reset"
import { defaultTitle, generatedTitle, quickRange } from "../src/features/reports/service"
import { CALENDAR_SCOPE } from "../src/features/google-calendar/service"
import { addDays, manilaDateTime, manilaParts, manilaToday } from "../src/lib/format"
import type { Db } from "../src/server/db"
import * as s from "../src/server/db/schema"
import { seedChat, wipeChat } from "./seed-chat"
import { seedSubmissions } from "./seed-submissions"

export type SeedIds = Record<"ADMIN" | "STAFF" | "MEMBER2" | "ADVISER" | "NEW" | "FORMER", string>

/** A seeded person who already deleted their account (fixed id, so re-seeding reuses the row). */
const DELETED_SEED_ID = "00000000-0000-4000-8000-00000000dead"

async function upsertDeletedUser(db: Db) {
  const patch = anonymizedUser(DELETED_SEED_ID, new Date(Date.now() - 3 * 86_400_000))
  await db
    .insert(s.user)
    .values({ id: DELETED_SEED_ID, ...patch, consentedAt: new Date(Date.now() - 40 * 86_400_000) })
    .onConflictDoUpdate({ target: s.user.id, set: patch })
  return DELETED_SEED_ID
}

const LONG_TITLE =
  "Consolidate the survey responses from all three sections, clean the duplicates and prepare the summary tables for Ch. 4"

const SEED_INVITE_CODES = ["K7P4QX2M", "B4RN6CLD", "GR4NT227", "SC1FA1R5"]

/** Remove everything previously created by seed users (dev DB only). */
async function wipe(db: Db, userIds: string[]) {
  // Also match the seed's fixed invite codes: a seed project survives its creator's account
  // deletion (anonymized user, new id on re-seed) and would block the next insert.
  const projects = await db
    .select({ id: s.project.id })
    .from(s.project)
    .where(
      or(inArray(s.project.createdById, userIds), inArray(s.project.inviteCode, SEED_INVITE_CODES)),
    )
  const pids = projects.map((p) => p.id)
  await db
    .delete(s.notification)
    .where(
      pids.length
        ? or(inArray(s.notification.userId, userIds), inArray(s.notification.projectId, pids))
        : inArray(s.notification.userId, userIds),
    )
  await db.delete(s.notificationCheck).where(inArray(s.notificationCheck.userId, userIds))
  await db.delete(s.knownDevice).where(inArray(s.knownDevice.userId, userIds))
  await db
    .delete(s.account)
    .where(and(eq(s.account.providerId, "google"), like(s.account.accountId, "seed-google-%")))
  await db.delete(s.riskDismissal).where(inArray(s.riskDismissal.userId, userIds))
  if (pids.length) {
    // Co-pilot rows hang off the project; tasks made from notes point at their meeting.
    await db.delete(s.riskBrief).where(inArray(s.riskBrief.projectId, pids))
    await db.delete(s.riskDismissal).where(inArray(s.riskDismissal.projectId, pids))
    await db.delete(s.copilotUsage).where(inArray(s.copilotUsage.projectId, pids))
    // Ask Dueable history and download records also point at the project.
    await db.delete(s.assistantMessage).where(inArray(s.assistantMessage.projectId, pids))
    await db.delete(s.exportLog).where(inArray(s.exportLog.projectId, pids))
    await db.update(s.task).set({ sourceMeetingId: null }).where(inArray(s.task.projectId, pids))
    const meetings = await db
      .select({ id: s.meeting.id })
      .from(s.meeting)
      .where(inArray(s.meeting.projectId, pids))
    const mids = meetings.map((m) => m.id)
    // Proposals (answers → options → proposals) and "I can't attend" notices go first.
    const props = await db
      .select({ id: s.meetingProposal.id })
      .from(s.meetingProposal)
      .where(inArray(s.meetingProposal.projectId, pids))
    if (props.length) {
      const opts = await db
        .select({ id: s.meetingProposalOption.id })
        .from(s.meetingProposalOption)
        .where(
          inArray(
            s.meetingProposalOption.proposalId,
            props.map((x) => x.id),
          ),
        )
      if (opts.length) {
        await db.delete(s.meetingProposalAnswer).where(
          inArray(
            s.meetingProposalAnswer.optionId,
            opts.map((x) => x.id),
          ),
        )
        await db.delete(s.meetingProposalOption).where(
          inArray(
            s.meetingProposalOption.id,
            opts.map((x) => x.id),
          ),
        )
      }
      await db.delete(s.meetingProposal).where(inArray(s.meetingProposal.projectId, pids))
    }
    if (mids.length) {
      await db.delete(s.meetingAbsenceNotice).where(inArray(s.meetingAbsenceNotice.meetingId, mids))
      await db.delete(s.meetingDecision).where(inArray(s.meetingDecision.meetingId, mids))
      await db.delete(s.meetingActionItem).where(inArray(s.meetingActionItem.meetingId, mids))
      await db.delete(s.meetingAttendance).where(inArray(s.meetingAttendance.meetingId, mids))
      await db.delete(s.meeting).where(inArray(s.meeting.id, mids))
    }
    const tasks = await db
      .select({ id: s.task.id })
      .from(s.task)
      .where(inArray(s.task.projectId, pids))
    const tids = tasks.map((t) => t.id)
    if (tids.length) {
      await db.delete(s.taskChecklistItem).where(inArray(s.taskChecklistItem.taskId, tids))
      await db.delete(s.taskComment).where(inArray(s.taskComment.taskId, tids))
      await db.delete(s.taskLink).where(inArray(s.taskLink.taskId, tids))
      await db.delete(s.task).where(inArray(s.task.id, tids))
    }
    const rounds = await db
      .select({ id: s.peerReviewRound.id })
      .from(s.peerReviewRound)
      .where(inArray(s.peerReviewRound.projectId, pids))
    if (rounds.length) {
      const rids = rounds.map((r) => r.id)
      await db.delete(s.peerRating).where(inArray(s.peerRating.roundId, rids))
      await db.delete(s.peerReviewRound).where(inArray(s.peerReviewRound.id, rids))
    }
    await db.delete(s.report).where(inArray(s.report.projectId, pids))
    await db.delete(s.milestone).where(inArray(s.milestone.projectId, pids))
    await db.delete(s.phase).where(inArray(s.phase.projectId, pids))
    {
      const { wipeSubmissions } = await import("./seed-submissions")
      await wipeSubmissions(db, pids)
    }
    await wipeChat(db, pids)
    await db.delete(s.activity).where(inArray(s.activity.projectId, pids))
    await db.delete(s.projectMember).where(inArray(s.projectMember.projectId, pids))
    await db.delete(s.project).where(inArray(s.project.id, pids))
  }
  await db.delete(s.projectMember).where(or(inArray(s.projectMember.userId, userIds)))
  await db.delete(s.joinAttempt).where(inArray(s.joinAttempt.userId, userIds))
  await db.delete(s.exportLog).where(inArray(s.exportLog.userId, userIds))
  await db.delete(s.userPreference).where(inArray(s.userPreference.userId, userIds))
}

export async function seedFeatures(db: Db, ids: SeedIds): Promise<void> {
  const gone = await upsertDeletedUser(db)
  await wipe(db, [...Object.values(ids), gone])
  const today = manilaToday()
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

  // --- Projects ---------------------------------------------------------------------------
  const [thesis, cleanup, grant, archived] = await db
    .insert(s.project)
    .values([
      {
        name: "Thesis Group 3",
        description: "Grade 12 STEM research project.",
        school: "San Roque National High School",
        section: "12-STEM A",
        template: "thesis",
        inviteCode: "K7P4QX2M",
        createdById: ids.ADMIN,
        nextTaskNumber: 1,
      },
      {
        name: "Barangay Clean-up Drive",
        description: "Org event with the youth council.",
        template: "org_event",
        inviteCode: "B4RN6CLD",
        createdById: ids.STAFF,
        nextTaskNumber: 1,
      },
      {
        name: "Grant Proposal 2027",
        school: "PUP Manila",
        section: "BSIT 3-1",
        template: "blank",
        inviteCode: "GR4NT227",
        createdById: ids.ADMIN,
        nextTaskNumber: 1,
      },
      {
        name: "Science Fair 2025",
        school: "san roque  national high school",
        template: "blank",
        inviteCode: "SC1FA1R5",
        createdById: ids.ADMIN,
        nextTaskNumber: 1,
        archivedAt: daysAgo(30),
      },
    ])
    .returning()

  await db.insert(s.projectMember).values([
    { projectId: thesis.id, userId: ids.ADMIN, role: "leader", joinedAt: daysAgo(40) },
    { projectId: thesis.id, userId: ids.STAFF, role: "member", joinedAt: daysAgo(39) },
    { projectId: thesis.id, userId: ids.MEMBER2, role: "member", joinedAt: daysAgo(39) },
    { projectId: thesis.id, userId: ids.ADVISER, role: "adviser", joinedAt: daysAgo(38) },
    {
      projectId: thesis.id,
      userId: ids.FORMER,
      role: "member",
      joinedAt: daysAgo(39),
      removedAt: daysAgo(10),
    },
    { projectId: cleanup.id, userId: ids.STAFF, role: "leader", joinedAt: daysAgo(20) },
    { projectId: cleanup.id, userId: ids.ADMIN, role: "member", joinedAt: daysAgo(19) },
    { projectId: grant.id, userId: ids.ADMIN, role: "leader", joinedAt: daysAgo(2) },
    // Prof. Cruz advises at two schools plus a project with no school set (Your projects › Overview).
    { projectId: grant.id, userId: ids.ADVISER, role: "adviser", joinedAt: daysAgo(1) },
    { projectId: cleanup.id, userId: ids.ADVISER, role: "adviser", joinedAt: daysAgo(18) },
    { projectId: archived.id, userId: ids.ADMIN, role: "leader", joinedAt: daysAgo(300) },
    { projectId: archived.id, userId: ids.STAFF, role: "member", joinedAt: daysAgo(300) },
  ])

  // --- Tasks (Thesis Group 3) -------------------------------------------------------------
  type T = typeof s.task.$inferInsert
  const t = (n: number, title: string, extra: Partial<T> = {}): T => ({
    projectId: thesis.id,
    number: n,
    title,
    createdById: ids.ADMIN,
    ...extra,
  })
  const thesisTasks = await db
    .insert(s.task)
    .values([
      t(1, "Choose research topic", {
        status: "done",
        completedAt: daysAgo(30),
        assigneeId: ids.ADMIN,
      }),
      t(2, "Write Chapter 1 – Introduction", {
        status: "done",
        completedAt: daysAgo(15),
        assigneeId: ids.MEMBER2,
        priority: "high",
      }),
      t(3, "Write Chapter 2 – Review of Related Literature", {
        status: "for_review",
        assigneeId: ids.STAFF,
        priority: "high",
        dueDate: addDays(today, -1),
        description: "Cover at least 15 local and foreign studies. Use APA 7th edition.",
      }),
      t(4, "Write Chapter 3 – Methodology", {
        status: "in_progress",
        assigneeId: ids.MEMBER2,
        dueDate: addDays(today, -3),
        priority: "high",
      }),
      t(5, "Gather and analyze data", {
        status: "in_progress",
        assigneeId: ids.STAFF,
        dueDate: today,
      }),
      t(6, "Write Chapter 4 – Results and Discussion", {
        assigneeId: ids.STAFF,
        dueDate: addDays(today, 1),
      }),
      t(7, "Write Chapter 5 – Conclusion and Recommendations", {
        dueDate: addDays(today, 12),
        priority: "low",
      }),
      t(8, "Prepare defense slides", { priority: "medium" }),
      t(9, LONG_TITLE, {
        assigneeId: ids.MEMBER2,
        dueDate: addDays(today, 5),
        createdById: ids.STAFF,
      }),
      t(10, "Print survey questionnaires", {
        status: "todo",
        createdById: ids.STAFF,
        assigneeId: ids.STAFF,
        dueDate: addDays(today, 2),
        priority: "low",
      }),
      t(11, "Book the AVR for the pilot test", {
        status: "done",
        completedAt: daysAgo(3),
        assigneeId: ids.ADMIN,
        dueDate: addDays(today, -3),
      }),
      // Same day as #9 (and the "Survey instrument" deadline) → month cell shows "+2 more".
      t(12, "Encode survey responses (Section A)", {
        assigneeId: ids.STAFF,
        dueDate: addDays(today, 5),
        priority: "high",
      }),
      t(13, "Encode survey responses (Section B)", {
        assigneeId: ids.MEMBER2,
        dueDate: addDays(today, 5),
      }),
      t(14, "Check encoded data for typos", { dueDate: addDays(today, 5), priority: "low" }),
      // Insights: Ana on time + late + no due date; Ben's 2nd overdue; Paolo (removed) past work.
      t(15, "Draft survey questionnaire", {
        status: "done",
        assigneeId: ids.STAFF,
        dueDate: addDays(today, -20),
        completedAt: daysAgo(21),
      }),
      t(16, "Pilot-test the questionnaire", {
        status: "done",
        assigneeId: ids.STAFF,
        dueDate: addDays(today, -12),
        completedAt: daysAgo(11),
      }),
      t(17, "Summarize interview notes", {
        status: "done",
        assigneeId: ids.STAFF,
        completedAt: daysAgo(6),
      }),
      t(18, "Collect signed consent forms", {
        assigneeId: ids.MEMBER2,
        dueDate: addDays(today, -2),
      }),
      t(19, "Build the literature matrix", {
        status: "done",
        assigneeId: ids.FORMER,
        dueDate: addDays(today, -25),
        completedAt: daysAgo(26),
      }),
      t(20, "Transcribe pilot interviews", {
        status: "done",
        assigneeId: ids.FORMER,
        dueDate: addDays(today, -18),
        completedAt: daysAgo(18),
      }),
      t(21, "Draft the sampling plan", {
        status: "done",
        assigneeId: ids.FORMER,
        completedAt: daysAgo(16),
      }),
    ])
    .returning({ id: s.task.id, number: s.task.number })
  const byNum = (n: number) => thesisTasks.find((x) => x.number === n)!.id
  // Deleted account: past member with a done task and a comment, shown as "Deleted user".
  await db.insert(s.projectMember).values({
    projectId: thesis.id,
    userId: gone,
    role: "member",
    joinedAt: daysAgo(39),
    removedAt: daysAgo(3),
  })
  await db.insert(s.task).values({
    projectId: thesis.id,
    number: 22,
    title: "Photocopy the survey forms",
    status: "done",
    assigneeId: gone,
    createdById: ids.ADMIN,
    dueDate: addDays(today, -12),
    completedAt: daysAgo(12),
  })
  await db.insert(s.activity).values({
    projectId: thesis.id,
    actorId: gone,
    type: "member_left",
    createdAt: daysAgo(3),
  })
  await db
    .update(s.project)
    .set({ nextTaskNumber: 23 })
    .where(inArray(s.project.id, [thesis.id]))

  await db.insert(s.taskChecklistItem).values([
    { taskId: byNum(3), text: "Find 10 local studies", position: 1, doneAt: daysAgo(4) },
    { taskId: byNum(3), text: "Find 5 foreign studies", position: 2, doneAt: daysAgo(2) },
    { taskId: byNum(3), text: "Write synthesis", position: 3 },
    { taskId: byNum(3), text: "Format references in APA", position: 4 },
    { taskId: byNum(3), text: "Proofread", position: 5 },
    { taskId: byNum(5), text: "Encode responses", position: 1, doneAt: daysAgo(1) },
    { taskId: byNum(5), text: "Run descriptive statistics", position: 2 },
  ])
  await db.insert(s.taskComment).values([
    {
      taskId: byNum(3),
      authorId: ids.STAFF,
      body: "Draft is in the Drive folder. Moved to For review.",
      createdAt: daysAgo(1),
    },
    {
      taskId: byNum(3),
      authorId: ids.ADVISER,
      body: "Please add more studies from 2020 onwards.\nAlso check the citation format.",
      createdAt: new Date(Date.now() - 3 * 3600_000),
    },
    {
      taskId: byNum(4),
      authorId: ids.ADMIN,
      body: "Ben, can you share your outline today?",
      createdAt: daysAgo(2),
    },
    {
      taskId: byNum(3),
      authorId: gone,
      body: "I added two more local studies to the matrix.",
      createdAt: daysAgo(5),
    },
    {
      taskId: byNum(20),
      authorId: ids.FORMER,
      body: "Transcripts are in the shared folder.",
      createdAt: daysAgo(18),
    },
  ])
  await db.insert(s.taskLink).values([
    {
      taskId: byNum(3),
      url: "https://docs.google.com/document/d/1seedChapter2Draft/edit",
      label: "Google Doc",
      addedById: ids.STAFF,
    },
    {
      taskId: byNum(5),
      url: "https://docs.google.com/spreadsheets/d/1seedSurveyData/edit",
      label: "Google Sheet",
      addedById: ids.STAFF,
    },
  ])

  // --- Tasks (Barangay Clean-up Drive) ----------------------------------------------------
  await db.insert(s.task).values(
    [
      "Set event goals and budget",
      "Book the venue",
      "Invite speakers",
      "Prepare program flow",
      "Promote on social media",
    ].map((title, i) => ({
      projectId: cleanup.id,
      number: i + 1,
      title,
      createdById: ids.STAFF,
      status: (i < 2 ? "done" : i === 2 ? "in_progress" : "todo") as s.TaskStatus,
      completedAt: i < 2 ? daysAgo(5 - i) : null,
      assigneeId: i === 2 || i === 4 ? ids.ADMIN : null,
      dueDate: i === 4 ? addDays(today, 3) : null,
    })),
  )
  await db
    .update(s.project)
    .set({ nextTaskNumber: 6 })
    .where(inArray(s.project.id, [cleanup.id]))
  await db.insert(s.task).values({
    projectId: archived.id,
    number: 1,
    title: "Submit fair entry",
    status: "done",
    completedAt: daysAgo(310),
    createdById: ids.ADMIN,
  })
  await db
    .update(s.project)
    .set({ nextTaskNumber: 2 })
    .where(inArray(s.project.id, [archived.id]))

  // --- Activity ---------------------------------------------------------------------------
  await db.insert(s.activity).values([
    { projectId: thesis.id, actorId: ids.STAFF, type: "member_joined", createdAt: daysAgo(39) },
    {
      projectId: thesis.id,
      actorId: ids.ADMIN,
      type: "member_removed",
      subjectUserId: ids.FORMER,
      createdAt: daysAgo(10),
    },
    { projectId: thesis.id, actorId: ids.MEMBER2, type: "member_joined", createdAt: daysAgo(39) },
    {
      projectId: thesis.id,
      actorId: ids.ADMIN,
      type: "role_changed",
      subjectUserId: ids.ADVISER,
      payload: { role: "adviser" },
      createdAt: daysAgo(38),
    },
    {
      projectId: thesis.id,
      actorId: ids.ADMIN,
      type: "task_done",
      taskId: byNum(11),
      payload: { number: 11, title: "Book the AVR for the pilot test" },
      createdAt: daysAgo(3),
    },
    {
      projectId: thesis.id,
      actorId: ids.STAFF,
      type: "task_moved",
      taskId: byNum(3),
      payload: {
        number: 3,
        title: "Write Chapter 2 – Review of Related Literature",
        status: "for_review",
      },
      createdAt: daysAgo(1),
    },
    {
      projectId: thesis.id,
      actorId: ids.ADVISER,
      type: "comment_added",
      taskId: byNum(3),
      payload: { number: 3, title: "Write Chapter 2 – Review of Related Literature" },
      createdAt: new Date(Date.now() - 3 * 3600_000),
    },
  ])

  const {
    ch2,
    survey,
    slides: slidesDel,
  } = await seedSubmissions(db, ids, {
    thesisId: thesis.id,
    cleanupId: cleanup.id,
  })

  // --- Notifications (bell) ---------------------------------------------------------------
  // Ana: 3 unread + 4 read (one from archived Science Fair 2025); her daily due check is marked
  // done so the count stays 3. Carlo/Prof. Cruz: "submitted" unread (Carlo's lazy check adds
  // "Defense slides outline is due"). Ben: 8 seeded + 4 from his lazy check (overdue #4, #18,
  // Chapter 2; slides due soon) → "9+". Paolo: one row from the project he was removed from (hidden).
  const hrs = (n: number) => new Date(Date.now() - n * 3600_000)
  const tk = (n: number) => {
    const row = thesisTasks.find((x) => x.number === n)!
    return { taskId: row.id, number: n }
  }
  const TITLES: Record<number, string> = {
    2: "Write Chapter 1 – Introduction",
    4: "Write Chapter 3 – Methodology",
    5: "Gather and analyze data",
    6: "Write Chapter 4 – Results and Discussion",
    9: LONG_TITLE,
    12: "Encode survey responses (Section A)",
    13: "Encode survey responses (Section B)",
    18: "Collect signed consent forms",
    19: "Build the literature matrix",
  }
  const assigned = (to: string, n: number, at: Date, read = false) => {
    const { taskId, number } = tk(n)
    return {
      userId: to,
      projectId: thesis.id,
      kind: "task_assigned" as const,
      actorId: ids.ADMIN,
      taskId,
      payload: { number, title: TITLES[n] },
      readAt: read ? at : null,
      createdAt: at,
    }
  }
  const deliverableFor = (
    to: string,
    d: { id: string; title: string; dueAt: Date },
    at: Date,
    read = false,
  ) => ({
    userId: to,
    projectId: thesis.id,
    kind: "deliverable_assigned" as const,
    actorId: ids.ADMIN,
    deliverableId: d.id,
    payload: { title: d.title, dueAt: d.dueAt.getTime() },
    readAt: read ? at : null,
    createdAt: at,
  })
  const received = (
    to: string,
    from: string,
    d: { id: string; title: string },
    v: number,
    at: Date,
  ) => ({
    userId: to,
    projectId: thesis.id,
    kind: "submission_received" as const,
    actorId: from,
    deliverableId: d.id,
    payload: { title: d.title, version: v },
    createdAt: at,
  })
  const [archivedTask] = await db
    .select({ id: s.task.id })
    .from(s.task)
    .where(eq(s.task.projectId, archived.id))
  await db.insert(s.notification).values([
    // Ana — unread
    {
      userId: ids.STAFF,
      projectId: thesis.id,
      kind: "task_due_soon",
      ...{ taskId: tk(6).taskId },
      payload: { number: 6, title: TITLES[6], dueDate: addDays(today, 1) },
      dedupeKey: `task_due_soon:${tk(6).taskId}:${addDays(today, 1)}`,
      createdAt: hrs(2),
    },
    {
      userId: ids.STAFF,
      projectId: thesis.id,
      kind: "submission_needs_revision",
      actorId: ids.ADVISER,
      deliverableId: ch2.id,
      payload: { title: ch2.title },
      createdAt: hrs(26),
    },
    assigned(ids.STAFF, 12, hrs(0.5)),
    // Ana — read
    {
      userId: ids.STAFF,
      projectId: thesis.id,
      kind: "submission_approved",
      actorId: ids.ADVISER,
      deliverableId: survey.id,
      payload: { title: survey.title },
      readAt: daysAgo(3),
      createdAt: daysAgo(3),
    },
    assigned(ids.STAFF, 5, daysAgo(6), true),
    deliverableFor(ids.STAFF, survey, daysAgo(8), true),
    {
      userId: ids.STAFF,
      projectId: archived.id,
      kind: "task_assigned",
      actorId: ids.ADMIN,
      taskId: archivedTask.id,
      payload: { number: 1, title: "Submit fair entry" },
      readAt: daysAgo(20),
      createdAt: daysAgo(20),
    },
    // Carlo and Prof. Cruz — "submitted" (Ana v2; Ben, the long name, v1)
    received(ids.ADMIN, ids.STAFF, ch2, 2, hrs(3)),
    received(ids.ADVISER, ids.STAFF, ch2, 2, hrs(3)),
    received(ids.ADMIN, ids.MEMBER2, survey, 1, hrs(30)),
    received(ids.ADVISER, ids.MEMBER2, survey, 1, hrs(30)),
    // Ben — 8 unread (+4 from his first lazy check)
    assigned(ids.MEMBER2, 9, hrs(1)),
    assigned(ids.MEMBER2, 13, hrs(5)),
    assigned(ids.MEMBER2, 18, daysAgo(4)),
    assigned(ids.MEMBER2, 4, daysAgo(10)),
    assigned(ids.MEMBER2, 2, daysAgo(15)),
    deliverableFor(ids.MEMBER2, slidesDel, daysAgo(2)),
    deliverableFor(ids.MEMBER2, survey, daysAgo(9)),
    deliverableFor(ids.MEMBER2, ch2, daysAgo(12)),
    // Paolo — removed from Thesis Group 3: stays in the database, never shown
    assigned(ids.FORMER, 19, daysAgo(12)),
  ])
  await db.insert(s.notificationCheck).values({ userId: ids.STAFF, day: today })

  // --- Timeline: phases & milestones ------------------------------------------------------
  await db.insert(s.phase).values([
    {
      projectId: thesis.id,
      name: "Proposal",
      startDate: addDays(today, -50),
      endDate: addDays(today, -21),
    },
    {
      projectId: thesis.id,
      name: "Data gathering",
      startDate: addDays(today, -20),
      endDate: addDays(today, 9),
    },
    {
      projectId: thesis.id,
      name: "Writing",
      startDate: addDays(today, 10),
      endDate: addDays(today, 40),
    },
    {
      projectId: thesis.id,
      name: "Defense",
      startDate: addDays(today, 41),
      endDate: addDays(today, 60),
    },
    {
      projectId: archived.id,
      name: "Build exhibit",
      startDate: addDays(today, -330),
      endDate: addDays(today, -305),
    },
  ])
  const [slides] = await db
    .select({ id: s.deliverable.id })
    .from(s.deliverable)
    .where(
      and(
        eq(s.deliverable.projectId, thesis.id),
        eq(s.deliverable.title, "Defense slides outline"),
      ),
    )
  await db.insert(s.milestone).values([
    { projectId: thesis.id, name: "Proposal defense", date: addDays(today, -21) },
    {
      projectId: thesis.id,
      name: "Final defense",
      date: addDays(today, 60),
      deliverableId: slides?.id ?? null,
    },
  ])

  // --- Peer evaluation (Thesis Group 3; Clean-up Drive has none) --------------------------
  const [midterm, final] = await db
    .insert(s.peerReviewRound)
    .values([
      {
        projectId: thesis.id,
        title: "Midterm peer evaluation",
        createdById: ids.ADMIN,
        createdAt: daysAgo(20),
        closedAt: daysAgo(14),
      },
      {
        projectId: thesis.id,
        title: "Final peer evaluation",
        createdById: ids.ADMIN,
        createdAt: daysAgo(2),
      },
    ])
    .returning()
  const C = ids.ADMIN
  const A = ids.STAFF
  const B = ids.MEMBER2
  const P = ids.FORMER
  const rating = (
    roundId: string,
    raterId: string,
    rateeId: string,
    score: number,
    comment: string | null,
    ago: number,
  ) => ({
    roundId,
    raterId,
    rateeId,
    score,
    comment,
    updatedAt: daysAgo(ago),
    createdAt: daysAgo(ago),
  })
  await db
    .insert(s.peerRating)
    .values([
      rating(midterm.id, C, A, 5, "Organized the survey and kept everyone on schedule.", 15),
      rating(midterm.id, C, B, 3, "Good ideas, but drafts came in late.", 15),
      rating(midterm.id, C, P, 4, null, 15),
      rating(midterm.id, A, C, 4, "Clear task assignments.", 16),
      rating(midterm.id, A, B, 3, null, 16),
      rating(midterm.id, A, P, 5, "Transcripts were thorough.", 16),
      rating(midterm.id, B, C, 5, null, 17),
      rating(midterm.id, B, A, 5, "Always helped me with the citations.", 17),
      rating(midterm.id, P, A, 4, null, 18),
      rating(midterm.id, P, B, 4, "Asks good questions in meetings.", 18),
      rating(midterm.id, P, C, 4, null, 18),
      rating(final.id, A, C, 4, "Kept the timeline realistic.", 1),
    ])

  // --- Reports ----------------------------------------------------------------------------
  // Thesis Group 3: last month (Adviser, notes incl. a 2,000-char one) + a Funder Q4 update + one
  // archived; Barangay Clean-up Drive: one Funder report by Ana (its Leader).
  const now = new Date()
  const lastMonth = quickRange("last_month", now)
  const q4Year = manilaParts(now).year
  const longNote = Array.from(
    { length: 40 },
    (_, i) =>
      `${i + 1}. Survey permits from the barangay hall were delayed again this week.${i % 5 === 4 ? "\n" : " "}`,
  )
    .join("")
    .slice(0, 2000)
  const lastWeek = quickRange("last_week", now)
  await db.insert(s.report).values([
    {
      projectId: thesis.id,
      title: defaultTitle(lastMonth, now),
      startDate: lastMonth.from,
      endDate: lastMonth.to,
      template: "adviser",
      highlights: "Chapter 2 approved.\nSurvey questionnaire validated by Prof. Cruz.",
      problems: longNote,
      nextSteps: "Finish data gathering.\nDraft Chapter 4 tables.",
      createdById: ids.ADMIN,
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
    },
    {
      // One-click "Generate progress report" result nobody has reviewed yet (AI summary).
      projectId: thesis.id,
      title: generatedTitle(lastWeek),
      startDate: lastWeek.from,
      endDate: lastWeek.to,
      template: "adviser",
      summary:
        "The group finished the Section A tally and validated the questionnaire. Two tasks slipped past their due dates; Ben's pilot test is the main risk for next week.",
      summaryAiAssisted: true,
      createdById: ids.ADMIN,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    },
    {
      projectId: thesis.id,
      title: "Funder update – Q4",
      startDate: `${q4Year}-10-01`,
      endDate: `${q4Year}-12-31`,
      template: "funder",
      highlights: "Data gathering on schedule.",
      createdById: ids.ADMIN,
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
    },
    {
      projectId: thesis.id,
      title: "Old draft report",
      startDate: addDays(today, -60),
      endDate: addDays(today, -31),
      template: "adviser",
      createdById: ids.ADMIN,
      archivedAt: daysAgo(5),
    },
    {
      projectId: cleanup.id,
      title: "Clean-up drive funder report",
      startDate: lastMonth.from,
      endDate: addDays(today, 0),
      template: "funder",
      highlights: "120 volunteers joined the first clean-up.",
      problems: "Garbage pickup schedule changed twice.",
      createdById: ids.STAFF,
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
    },
  ])

  // --- Meetings ---------------------------------------------------------------------------
  // Thesis Group 3 covers every case: upcoming in person, online with a pasted link, happening
  // now, past with minutes + 3 action items (one already a task, one for a removed member),
  // cancelled, a 2,000-char agenda, a Google meeting owned by Carlo and one where Google failed.
  // Barangay Clean-up Drive: one in person (Ana leads). Grant Proposal 2027: none. Science Fair
  // 2025 (archived): one past meeting.
  const at = (n: number, time: string) => manilaDateTime(addDays(today, n), time)
  const minutesAgo = (n: number) => new Date(now.getTime() - n * 60_000)
  const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000)
  const longAgenda = Array.from(
    { length: 30 },
    (_, i) =>
      `${i + 1}. Walk through slide ${i + 1} of the defense deck and agree on who answers panel questions.\n`,
  )
    .join("")
    .slice(0, 2000)
  const m = (
    title: string,
    extra: Omit<typeof s.meeting.$inferInsert, "projectId" | "title" | "createdById">,
  ) => ({
    projectId: thesis.id,
    title,
    createdById: ids.ADMIN,
    ...extra,
  })
  const meetingRows = await db
    .insert(s.meeting)
    .values([
      m("Chapter 3 planning", {
        startsAt: at(3, "16:00"),
        endsAt: at(3, "17:00"),
        location: "Room 304",
        agenda: "1. Survey design\n2. Timeline for Chapter 3\n3. Who writes which section",
      }),
      m("Survey results review", {
        startsAt: at(5, "10:00"),
        endsAt: at(5, "11:00"),
        meetingUrl: "https://zoom.us/j/1234567890",
        agenda: "Go through the Section A and B tallies.",
      }),
      m("Weekly stand-up", {
        startsAt: minutesAgo(20),
        endsAt: plus(now, 100),
        location: "Room 304",
        meetingUrl: "https://meet.google.com/abc-defg-hij",
        agenda: "What did you finish, what is next, is anything blocking you?",
        // Messy Taglish notes for the co-pilot's "Find action items" (Jun isn't a member).
        minutes: [
          "update: tapos na daw si Ana sa Section A tally, B pa lang kulang",
          "Ben - i-pilot ulit yung questionnaire sa 10 Grade 11 bago Friday",
          "napagkasunduan na Google Forms na lang, hindi na paper",
          "si Carlo mag email kay Prof Cruz re: schedule ng consultation bukas",
          "sino mag-book ng AVR?? wala pa",
          "kay Jun daw yung photocopy (?) confirm muna",
        ].join("\n"),
      }),
      m("Chapter 2 wrap-up", {
        startsAt: at(-7, "15:00"),
        endsAt: at(-7, "16:30"),
        location: "Library discussion room",
        agenda: "1. Prof. Cruz's comments on Chapter 2\n2. Survey questionnaire\n3. Next meeting",
        minutes:
          "Chapter 2 is approved with minor edits. The questionnaire needs one more pilot before printing.\nAna drafts the remaining survey questions; Ben pilots the questionnaire with 10 Grade 11 students.",
      }),
      m("Library visit", {
        startsAt: at(2, "13:00"),
        endsAt: at(2, "15:00"),
        location: "City library",
        cancelledAt: daysAgo(1),
      }),
      m("Defense dry run", {
        startsAt: at(9, "13:00"),
        endsAt: at(9, "17:00"),
        location: "AVR, 2nd floor",
        agenda: longAgenda,
      }),
      m("Consultation with Prof. Cruz", {
        startsAt: at(6, "14:00"),
        endsAt: at(6, "15:00"),
        meetingUrl: "https://meet.google.com/seed-meet-lnk",
        googleOwnerId: ids.ADMIN,
        googleEventId: "seed-not-a-real-event",
        googleEventLink: "https://calendar.google.com/calendar/r",
      }),
      m("Data analysis kickoff", {
        startsAt: at(8, "09:00"),
        endsAt: at(8, "10:00"),
        googleOwnerId: ids.ADMIN,
      }),
      // Past, no minutes and no decisions: try "Generate minutes with AI" from scratch.
      m("Survey pilot debrief", {
        startsAt: at(-2, "16:00"),
        endsAt: at(-2, "17:00"),
        location: "Room 304",
        agenda: "1. What the pilot showed\n2. Fixes before printing",
      }),
      m("Chapter 1 review", {
        startsAt: at(-21, "15:00"),
        endsAt: at(-21, "16:00"),
        location: "Room 304",
        minutes: "Chapter 1 accepted.",
      }),
      {
        projectId: cleanup.id,
        title: "Clean-up briefing",
        startsAt: at(4, "07:00"),
        endsAt: at(4, "08:00"),
        location: "Barangay Hall",
        agenda: "Assign streets, gloves and sacks; meet at the covered court after.",
        createdById: ids.STAFF,
      },
      {
        projectId: archived.id,
        title: "Science fair booth planning",
        startsAt: at(-320, "15:00"),
        endsAt: at(-320, "16:00"),
        location: "Science lab",
        minutes: "Booth layout agreed.",
        createdById: ids.ADMIN,
      },
    ])
    .returning({ id: s.meeting.id, title: s.meeting.title, startsAt: s.meeting.startsAt })
  const meetingRow = (title: string) => meetingRows.find((r) => r.title === title)!
  const standUp = meetingRow("Weekly stand-up")
  const wrapUp = meetingRow("Chapter 2 wrap-up")
  const ch1 = meetingRow("Chapter 1 review")

  // Proposals (Thesis Group 3): 1 option; 3 options with mixed answers; every option passed
  // (Not scheduled); made official (Defense dry run); withdrawn. Notices: Ana can't attend
  // Chapter 3 planning; Survey results review has none.
  const dryRun = meetingRow("Defense dry run")
  const prop = (
    title: string,
    extra: Partial<typeof s.meetingProposal.$inferInsert> = {},
  ): typeof s.meetingProposal.$inferInsert => ({
    projectId: thesis.id,
    title,
    createdById: ids.ADMIN,
    createdAt: daysAgo(1),
    ...extra,
  })
  const props = await db
    .insert(s.meetingProposal)
    .values([
      prop("Budget check-in", { location: "Room 304" }),
      prop("Defense prep", {
        meetingUrl: "https://meet.google.com/seed-prop-osal",
        agenda: "Mock panel questions and who answers which.",
      }),
      prop("Survey printing run", { createdAt: daysAgo(6) }),
      prop("Defense dry run", { location: "AVR, 2nd floor", meetingId: dryRun.id }),
      prop("Field trip planning", { withdrawnAt: daysAgo(1) }),
    ])
    .returning({ id: s.meetingProposal.id, title: s.meetingProposal.title })
  const propId = (t: string) => props.find((x) => x.title === t)!.id
  const opt = (proposal: string, n: number, start: string, end: string, position = 0) => ({
    proposalId: propId(proposal),
    startsAt: at(n, start),
    endsAt: at(n, end),
    position,
  })
  const opts = await db
    .insert(s.meetingProposalOption)
    .values([
      opt("Budget check-in", 4, "17:00", "18:00"),
      opt("Defense prep", 6, "15:00", "16:00", 0),
      opt("Defense prep", 7, "13:00", "14:00", 1),
      opt("Defense prep", 8, "10:00", "11:00", 2),
      opt("Survey printing run", -2, "09:00", "10:00", 0),
      opt("Survey printing run", -1, "14:00", "15:00", 1),
      opt("Defense dry run", 9, "13:00", "17:00", 0),
      opt("Defense dry run", 10, "13:00", "17:00", 1),
      opt("Field trip planning", 12, "08:00", "12:00"),
    ])
    .returning({
      id: s.meetingProposalOption.id,
      proposalId: s.meetingProposalOption.proposalId,
      startsAt: s.meetingProposalOption.startsAt,
    })
  const optsOf = (t: string) =>
    opts
      .filter((o) => o.proposalId === propId(t))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const [prepA, prepB, prepC] = optsOf("Defense prep")
  const [dryA] = optsOf("Defense dry run")
  await db
    .update(s.meetingProposal)
    .set({ officialOptionId: dryA.id })
    .where(eq(s.meetingProposal.id, propId("Defense dry run")))
  await db.insert(s.meetingProposalAnswer).values([
    { optionId: prepA.id, userId: ids.ADMIN, answer: "free" },
    { optionId: prepB.id, userId: ids.ADMIN, answer: "free" },
    { optionId: prepC.id, userId: ids.ADMIN, answer: "busy" },
    { optionId: prepA.id, userId: ids.STAFF, answer: "free" },
    { optionId: prepB.id, userId: ids.STAFF, answer: "busy" },
    { optionId: prepB.id, userId: ids.MEMBER2, answer: "busy" },
    { optionId: prepA.id, userId: ids.ADVISER, answer: "busy" },
    { optionId: prepC.id, userId: ids.ADVISER, answer: "free" },
    { optionId: dryA.id, userId: ids.STAFF, answer: "free" },
  ])
  await db.insert(s.meetingAbsenceNotice).values({
    meetingId: meetingRow("Chapter 3 planning").id,
    userId: ids.STAFF,
    reason: "Family emergency",
  })
  await db.insert(s.meetingAttendance).values([
    // Past: Ana present, Ben late, the deleted user present, Prof. Cruz present; Carlo absent.
    {
      meetingId: wrapUp.id,
      userId: ids.STAFF,
      status: "present",
      checkedInAt: plus(wrapUp.startsAt, -3),
    },
    {
      meetingId: wrapUp.id,
      userId: ids.MEMBER2,
      status: "late",
      checkedInAt: plus(wrapUp.startsAt, 14),
    },
    {
      meetingId: wrapUp.id,
      userId: gone,
      status: "present",
      checkedInAt: plus(wrapUp.startsAt, 2),
    },
    { meetingId: wrapUp.id, userId: ids.ADVISER, status: "present", checkedInAt: wrapUp.startsAt },
    { meetingId: ch1.id, userId: ids.ADMIN, status: "present", checkedInAt: ch1.startsAt },
    { meetingId: ch1.id, userId: ids.STAFF, status: "present", checkedInAt: ch1.startsAt },
    { meetingId: ch1.id, userId: ids.MEMBER2, status: "excused", markedById: ids.ADMIN },
    // Happening now: Ben already checked in (late); Ana, Carlo and Prof. Cruz can tap "I'm here".
    { meetingId: standUp.id, userId: ids.MEMBER2, status: "late", checkedInAt: minutesAgo(5) },
  ])
  await db.insert(s.meetingActionItem).values([
    {
      meetingId: wrapUp.id,
      text: "Draft survey questions",
      assigneeId: ids.STAFF,
      dueDate: addDays(today, 7),
      position: 0,
    },
    {
      meetingId: wrapUp.id,
      text: "Pilot-test the questionnaire",
      assigneeId: ids.STAFF,
      dueDate: addDays(today, -12),
      taskId: byNum(16),
      position: 1,
    },
    {
      meetingId: wrapUp.id,
      text: "Ask the registrar for the Grade 11 class list",
      assigneeId: ids.FORMER,
      position: 2,
    },
  ])
  // Decisions: past wrap-up (minutes + decisions), stand-up now, archived project's meeting.
  // Chapter 1 review keeps minutes without decisions.
  const archivedMeeting = meetingRow("Science fair booth planning")
  const decide = (
    meetingId: string,
    projectId: string,
    text: string,
    position: number,
    by: string,
  ) => ({
    meetingId,
    projectId,
    text,
    position,
    createdById: by,
  })
  // Archived project: its last risk check (Home shows "Last checked …").
  await db.insert(s.riskBrief).values({
    projectId: archived.id,
    day: addDays(today, -2),
    data: { risks: [], sentences: [] },
    ai: false,
    createdAt: daysAgo(2),
    updatedAt: daysAgo(2),
  })
  await db
    .insert(s.meetingDecision)
    .values([
      decide(wrapUp.id, thesis.id, "Chapter 2 is approved with minor edits", 0, ids.ADMIN),
      decide(
        wrapUp.id,
        thesis.id,
        "Pilot the questionnaire once more before printing",
        1,
        ids.ADMIN,
      ),
      decide(standUp.id, thesis.id, "Use Google Forms instead of a paper survey", 0, ids.ADMIN),
      decide(archivedMeeting.id, archived.id, "Booth uses the solar oven exhibit", 0, ids.ADMIN),
    ])
  const ch3 = meetingRow("Chapter 3 planning")
  const library = meetingRow("Library visit")
  await db.insert(s.notification).values([
    {
      userId: ids.STAFF,
      projectId: thesis.id,
      kind: "meeting_scheduled",
      actorId: ids.ADMIN,
      meetingId: ch3.id,
      payload: { title: ch3.title, startsAt: ch3.startsAt.getTime() },
      createdAt: minutesAgo(30),
    },
    {
      userId: ids.STAFF,
      projectId: thesis.id,
      kind: "meeting_cancelled",
      actorId: ids.ADMIN,
      meetingId: library.id,
      payload: { title: library.title, startsAt: library.startsAt.getTime() },
      createdAt: daysAgo(1),
    },
  ])
  // Dev only: Carlo "connected" to Google Calendar with a fake token row, so the connected UI
  // and the "Google failed" path (any real call fails) can be looked at without Google.
  await db.insert(s.account).values({
    accountId: "seed-google-carlo",
    providerId: "google",
    userId: ids.ADMIN,
    scope: `openid,email,profile,${CALENDAR_SCOPE}`,
    accessToken: "seed-not-a-token",
    refreshToken: "seed-not-a-token",
    accessTokenExpiresAt: daysAgo(1),
  })

  await seedChat(db, ids, { thesis: thesis.id, archived: archived.id }, gone)

  await seedSignInSafety(db, ids, { thesis: thesis.id, archived: archived.id }, gone)

  // Shared demo (same builder and reset as the app's "Try the demo").
  await ensureDemo(db, new Date(), { force: true })
}

const UA_WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const UA_IPAD_SAFARI =
  "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"

/**
 * Sign-in safety cases: Carlo has two other (fake) signed-in devices, so with the real one the list
 * shows 3; Benz was last active 75 days ago (open tasks in Thesis Group 3); the Activity log has
 * every entry type in Thesis Group 3, none in Grant Proposal 2027, and the archive in Science Fair.
 */
async function seedSignInSafety(
  db: Db,
  ids: SeedIds,
  p: { thesis: string; archived: string },
  gone: string,
) {
  const now = new Date()
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)
  await db
    .update(s.user)
    .set({ lastSeenAt: now })
    .where(inArray(s.user.id, [ids.ADMIN, ids.STAFF, ids.ADVISER, ids.NEW, ids.FORMER]))
  await db
    .update(s.user)
    .set({ lastSeenAt: daysAgo(75) })
    .where(eq(s.user.id, ids.MEMBER2))

  // Dev-only fake sessions (random tokens nobody holds; never valid cookies).
  await db.insert(s.session).values([
    {
      userId: ids.ADMIN,
      token: `seed-${randomUUID()}`,
      userAgent: UA_WINDOWS_CHROME,
      createdAt: daysAgo(7),
      updatedAt: daysAgo(3),
      expiresAt: new Date(daysAgo(3).getTime() + 7 * 86_400_000),
    },
    {
      userId: ids.ADMIN,
      token: `seed-${randomUUID()}`,
      userAgent: UA_IPAD_SAFARI,
      createdAt: daysAgo(5),
      updatedAt: daysAgo(1),
      expiresAt: new Date(daysAgo(1).getTime() + 7 * 86_400_000),
    },
  ])
  await db.insert(s.knownDevice).values([
    { userId: ids.ADMIN, deviceKey: "chrome|windows|computer", label: "Chrome on Windows" },
    { userId: ids.ADMIN, deviceKey: "safari|ipados|tablet", label: "Safari on iPad" },
  ])

  await db.insert(s.activity).values([
    {
      projectId: p.thesis,
      actorId: ids.ADMIN,
      type: "role_changed",
      subjectUserId: ids.STAFF,
      payload: { from: "adviser", role: "member" },
      createdAt: daysAgo(30),
    },
    {
      projectId: p.thesis,
      actorId: ids.ADVISER,
      type: "member_joined",
      payload: { role: "member" },
      createdAt: daysAgo(38),
    },
    { projectId: p.thesis, actorId: ids.ADMIN, type: "invite_reset", createdAt: daysAgo(25) },
    { projectId: p.thesis, actorId: ids.ADMIN, type: "invite_turned_off", createdAt: daysAgo(24) },
    { projectId: p.thesis, actorId: ids.ADMIN, type: "invite_turned_on", createdAt: daysAgo(22) },
    { projectId: p.thesis, actorId: ids.ADMIN, type: "project_archived", createdAt: daysAgo(21) },
    { projectId: p.thesis, actorId: ids.ADMIN, type: "project_restored", createdAt: daysAgo(20) },
    {
      projectId: p.thesis,
      actorId: gone,
      type: "member_joined",
      payload: { role: "member" },
      createdAt: daysAgo(36),
    },
    {
      projectId: p.archived,
      actorId: ids.ADMIN,
      type: "project_archived",
      createdAt: daysAgo(200),
    },
  ])
}

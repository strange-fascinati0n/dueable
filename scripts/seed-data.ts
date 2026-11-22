// Feature seed data (dev only; called by scripts/seed.ts after assertDevDb()).
import { and, eq, inArray, or } from "drizzle-orm"
import { anonymizedUser } from "../src/features/account/service"
import { ensureDemo } from "../src/features/demo/reset"
import { defaultTitle, quickRange } from "../src/features/reports/service"
import { addDays, manilaParts, manilaToday } from "../src/lib/format"
import type { Db } from "../src/server/db"
import * as s from "../src/server/db/schema"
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
  if (pids.length) {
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
    await db.delete(s.activity).where(inArray(s.activity.projectId, pids))
    await db.delete(s.projectMember).where(inArray(s.projectMember.projectId, pids))
    await db.delete(s.project).where(inArray(s.project.id, pids))
  }
  await db.delete(s.projectMember).where(or(inArray(s.projectMember.userId, userIds)))
  await db.delete(s.joinAttempt).where(inArray(s.joinAttempt.userId, userIds))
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
        template: "blank",
        inviteCode: "GR4NT227",
        createdById: ids.ADMIN,
        nextTaskNumber: 1,
      },
      {
        name: "Science Fair 2025",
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

  // Shared demo (same builder and reset as the app's "Try the demo").
  await ensureDemo(db, new Date(), { force: true })
}

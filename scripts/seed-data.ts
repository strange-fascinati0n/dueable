// Feature seed data (dev only; called by scripts/seed.ts after assertDevDb()).
import { and, eq, inArray, or } from "drizzle-orm"
import { addDays, manilaToday } from "../src/lib/format"
import type { Db } from "../src/server/db"
import * as s from "../src/server/db/schema"
import { seedSubmissions } from "./seed-submissions"

export type SeedIds = Record<"ADMIN" | "STAFF" | "MEMBER2" | "ADVISER" | "NEW" | "FORMER", string>

const LONG_TITLE =
  "Consolidate the survey responses from all three sections, clean the duplicates and prepare the summary tables for Ch. 4"

/** Remove everything previously created by seed users (dev DB only). */
async function wipe(db: Db, userIds: string[]) {
  const projects = await db
    .select({ id: s.project.id })
    .from(s.project)
    .where(inArray(s.project.createdById, userIds))
  const pids = projects.map((p) => p.id)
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
  await wipe(db, Object.values(ids))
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
  await db
    .update(s.project)
    .set({ nextTaskNumber: 22 })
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

  await seedSubmissions(db, ids, { thesisId: thesis.id, cleanupId: cleanup.id })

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
}

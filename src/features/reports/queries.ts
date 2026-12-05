import { loadAttendanceData } from "@/features/meetings/queries"
import { attendanceRates, heldInRange } from "@/features/meetings/service"
import { and, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm"
import { loadInsightData, projectPeople } from "@/features/insights/queries"
import { closedRoundScores } from "@/features/peer-review/queries"
import { assigneesFor, personStatus } from "@/features/submissions/service"
import { listMilestones, listPhases } from "@/features/timeline/queries"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  deliverable,
  deliverableAssignee,
  report,
  submission,
  submissionReview,
  task,
  user,
  type ReviewDecision,
} from "@/server/db/schema"
import {
  type DayRange,
  type DeliverableInput,
  memberRows,
  type Notes,
  noActivity,
  rangeBounds,
  type ReportData,
  reportDeliverables,
  type ReportTemplate,
  summarize,
} from "./service"

export type ReportListItem = {
  id: string
  title: string
  startDate: string
  endDate: string
  template: ReportTemplate
  updatedAt: Date
}

export async function listReports(projectId: string): Promise<ReportListItem[]> {
  return db
    .select({
      id: report.id,
      title: report.title,
      startDate: report.startDate,
      endDate: report.endDate,
      template: report.template,
      updatedAt: report.updatedAt,
    })
    .from(report)
    .where(and(eq(report.projectId, projectId), isNull(report.archivedAt)))
    .orderBy(desc(report.updatedAt))
}

const reviewer = alias(user, "reviewer")

/** A non-archived report of this project, with the author's (possibly anonymized) name. */
export async function getReport(projectId: string, reportId: string) {
  const [r] = await db
    .select({
      id: report.id,
      title: report.title,
      startDate: report.startDate,
      endDate: report.endDate,
      template: report.template,
      highlights: report.highlights,
      problems: report.problems,
      nextSteps: report.nextSteps,
      summary: report.summary,
      summaryAiAssisted: report.summaryAiAssisted,
      summaryById: report.summaryById,
      createdByName: personName(user),
      summaryByName: personName(reviewer),
    })
    .from(report)
    .innerJoin(user, eq(user.id, report.createdById))
    .leftJoin(reviewer, eq(reviewer.id, report.summaryById))
    .where(and(eq(report.id, reportId), eq(report.projectId, projectId), isNull(report.archivedAt)))
  if (!r) return null
  return { ...r, summaryByName: (r.summaryByName as string | null) ?? null }
}

/** Any non-archived task or deliverable? (the list page's empty state) */
export async function projectHasWork(projectId: string): Promise<boolean> {
  const [t] = await db
    .select({ id: task.id })
    .from(task)
    .where(and(eq(task.projectId, projectId), isNull(task.archivedAt)))
    .limit(1)
  if (t) return true
  const [d] = await db
    .select({ id: deliverable.id })
    .from(deliverable)
    .where(and(eq(deliverable.projectId, projectId), isNull(deliverable.archivedAt)))
    .limit(1)
  return Boolean(d)
}

/**
 * Deliverables with deadlines in the range and each person's status. Selects no comments, file
 * names or emails: only names, statuses, first-version times and the latest review decision.
 */
async function deliverablesInRange(
  projectId: string,
  bounds: { from: Date; to: Date },
  people: Awaited<ReturnType<typeof projectPeople>>,
  now: Date,
): Promise<DeliverableInput[]> {
  const ds = await db
    .select({
      id: deliverable.id,
      title: deliverable.title,
      dueAt: deliverable.dueAt,
      assignMode: deliverable.assignMode,
    })
    .from(deliverable)
    .where(
      and(
        eq(deliverable.projectId, projectId),
        isNull(deliverable.archivedAt),
        gte(deliverable.dueAt, bounds.from),
        lt(deliverable.dueAt, bounds.to),
      ),
    )
  if (!ds.length) return []
  const ids = ds.map((d) => d.id)
  const [selected, subs] = await Promise.all([
    db
      .select({
        deliverableId: deliverableAssignee.deliverableId,
        userId: deliverableAssignee.userId,
      })
      .from(deliverableAssignee)
      .where(inArray(deliverableAssignee.deliverableId, ids)),
    db
      .select({
        id: submission.id,
        deliverableId: submission.deliverableId,
        submitterId: submission.submitterId,
        status: submission.status,
        firstAt: sql<
          number | null
        >`(select (extract(epoch from min(sv.submitted_at)) * 1000)::bigint from submission_version sv where sv.submission_id = "submission"."id")`.mapWith(
          (v) => (v === null || v === undefined ? null : new Date(Number(v))),
        ),
      })
      .from(submission)
      .where(inArray(submission.deliverableId, ids)),
  ])
  const reviews = subs.length
    ? await db
        .select({
          submissionId: submissionReview.submissionId,
          decision: submissionReview.decision,
          createdAt: submissionReview.createdAt,
        })
        .from(submissionReview)
        .where(
          inArray(
            submissionReview.submissionId,
            subs.map((s) => s.id),
          ),
        )
        .orderBy(desc(submissionReview.createdAt))
    : []
  const latestReview = new Map<string, { decision: ReviewDecision; at: Date }>()
  for (const r of reviews) {
    if (!latestReview.has(r.submissionId)) {
      latestReview.set(r.submissionId, { decision: r.decision, at: r.createdAt })
    }
  }
  const active = people.filter((p) => p.active)
  const byId = new Map(people.map((p) => [p.userId, p]))
  return ds.map((d) => {
    const mine = subs.filter((s) => s.deliverableId === d.id)
    const assignees = assigneesFor(
      d.assignMode,
      selected.filter((s) => s.deliverableId === d.id).map((s) => s.userId),
      active,
    )
    const ids = [...new Set([...assignees, ...mine.map((s) => s.submitterId)])]
    return {
      id: d.id,
      title: d.title,
      dueAt: d.dueAt,
      people: ids.map((uid) => {
        const s = mine.find((x) => x.submitterId === uid) ?? null
        const p = byId.get(uid)
        return {
          userId: uid,
          name: p?.name ?? "Former member",
          former: !p?.active,
          status: personStatus(s, d.dueAt, now),
          firstAt: (s?.firstAt as Date | null) ?? null,
          review: s ? (latestReview.get(s.id) ?? null) : null,
        }
      }),
    }
  })
}

/**
 * Everything a report shows, computed live. Callers must have checked `report.view`. The Funder
 * template never computes or returns per-member rows.
 */
export async function loadReport(input: {
  projectId: string
  projectName: string
  title: string
  range: DayRange
  template: ReportTemplate
  preparedBy: string
  notes: Notes
  now: Date
}): Promise<ReportData> {
  const { projectId, range, template, now } = input
  const bounds = rangeBounds(range)
  // Reports are for Leaders/Advisers: "Nickname (Full name)".
  const people = await projectPeople(projectId, { full: true })
  const [data, phases, milestones, delivs, scores, attendance] = await Promise.all([
    loadInsightData(projectId, people),
    listPhases(projectId),
    listMilestones(projectId, []),
    deliverablesInRange(projectId, bounds, people, now),
    template === "adviser" ? closedRoundScores(projectId, bounds) : Promise.resolve([]),
    loadAttendanceData(projectId),
  ])
  // Meetings: held = started in the period and over by its end (or by now, for a live period).
  const meetingsTo = bounds.to < now ? bounds.to : now
  const meetingsHeld = attendance.meetings.filter((m) =>
    heldInRange(m, bounds.from, meetingsTo),
  ).length
  const rates =
    template === "adviser"
      ? attendanceRates(attendance.meetings, attendance.memberships, attendance.rows, {
          from: bounds.from,
          to: meetingsTo,
        })
      : new Map()
  const summary = {
    ...summarize({ tasks: data.tasks, phases, milestones }, range, now),
    meetingsHeld,
  }
  return {
    projectName: input.projectName,
    title: input.title,
    range,
    template,
    preparedBy: input.preparedBy,
    asOf: now,
    summary,
    noActivity: noActivity(summary, delivs.length),
    deliverables: reportDeliverables(delivs, template, now),
    members: memberRows(people, data, scores, range, template, now, rates),
    notes: input.notes,
  }
}

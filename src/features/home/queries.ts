import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { cache } from "react"
import { alias } from "drizzle-orm/pg-core"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  activity,
  deliverable,
  projectMember,
  submission,
  task,
  user,
  type MemberRole,
} from "@/server/db/schema"
import { projectInsightsWithData } from "@/features/insights/queries"
import { homeRatePrompt } from "@/features/peer-review/queries"
import { listDeliverables } from "@/features/submissions/queries"
import { listPhases } from "@/features/timeline/queries"
import { listProposals } from "@/features/meetings/proposal-queries"
import { type ActivityEntry, canSeeActivity, type HomeTask, type ReviewItem } from "./service"

export async function homeTasks(projectId: string): Promise<HomeTask[]> {
  return db
    .select({
      id: task.id,
      number: task.number,
      title: task.title,
      status: task.status,
      dueDate: task.dueDate,
      assigneeId: task.assigneeId,
      completedAt: task.completedAt,
      createdAt: task.createdAt,
    })
    .from(task)
    .where(and(eq(task.projectId, projectId), isNull(task.archivedAt)))
}

/** Submissions waiting for a review (status submitted), oldest first. */
export async function reviewQueue(projectId: string): Promise<ReviewItem[]> {
  const rows = await db
    .select({
      submissionId: submission.id,
      deliverableId: deliverable.id,
      deliverableTitle: deliverable.title,
      submitterName: personName(user),
      submitterId: submission.submitterId,
      submittedAtMs:
        sql<number>`(select (extract(epoch from max(sv.submitted_at)) * 1000)::bigint from submission_version sv where sv.submission_id = "submission"."id")`.mapWith(
          Number,
        ),
    })
    .from(submission)
    .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
    .innerJoin(user, eq(user.id, submission.submitterId))
    .where(
      and(
        eq(deliverable.projectId, projectId),
        isNull(deliverable.archivedAt),
        eq(submission.status, "submitted"),
      ),
    )
  return rows
    .map((r) => ({ ...r, submittedAt: new Date(r.submittedAtMs) }))
    .sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime())
}

const actor = alias(user, "actor")
const subject = alias(user, "subject")

export async function recentActivity(
  projectId: string,
  viewer: { id: string; role: MemberRole },
  limit = 20,
): Promise<ActivityEntry[]> {
  const rows = await db
    .select({
      id: activity.id,
      type: activity.type,
      actorName: personName(actor),
      subjectName: personName(subject),
      subjectUserId: activity.subjectUserId,
      payload: activity.payload,
      createdAt: activity.createdAt,
    })
    .from(activity)
    .innerJoin(actor, eq(actor.id, activity.actorId))
    .leftJoin(subject, eq(subject.id, activity.subjectUserId))
    .where(eq(activity.projectId, projectId))
    .orderBy(desc(activity.createdAt))
    .limit(limit * 3)
  return rows.filter((r) => canSeeActivity(r, viewer)).slice(0, limit)
}

// --- Home dashboard: per-request loaders --------------------------------------------------
// Each card is its own async component; these make the shared reads run once per request.
// Arguments are primitives so React's cache can match them.

export const dashTasks = cache((projectId: string) => homeTasks(projectId))
export const dashReviews = cache((projectId: string) => reviewQueue(projectId))
export const dashDeliverables = cache((projectId: string, viewerId: string, role: MemberRole) =>
  listDeliverables(projectId, { id: viewerId, role }),
)
export const dashPhases = cache((projectId: string) => listPhases(projectId))
/** Members (no `seeAll`) get only their own row and bar; `data` stays on the server. */
export const dashInsights = cache(
  (projectId: string, viewerId: string, seeAll: boolean, nowMs: number) =>
    projectInsightsWithData(projectId, { id: viewerId, seeAll }, "30d", new Date(nowMs)),
)
/** Proposals for the "Pick your free times" attention items (open/expired; filtered in service). */
export const dashProposals = cache((projectId: string) => listProposals(projectId))
/** Open peer-evaluation round + the viewer's rating progress (banner and attention share it). */
export const dashRatePrompt = cache((projectId: string, viewerId: string) =>
  homeRatePrompt(projectId, viewerId),
)
/** Active members' roles (no names): risk levels for Project health need who can take tasks. */
export const dashRoles = cache((projectId: string) =>
  db
    .select({ userId: projectMember.userId, role: projectMember.role })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt))),
)

import { and, asc, desc, eq, ilike, inArray, isNull, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { personName, personImage } from "@/server/db/person"
import {
  deliverable,
  deliverableAssignee,
  projectMember,
  submission,
  submissionReview,
  submissionVersion,
  user,
  type MemberRole,
  type SubmissionStatus,
} from "@/server/db/schema"
import {
  assigneesFor,
  canSeeSubmission,
  counts,
  isLate,
  personStatus,
  type PersonStatus,
  sortPeople,
} from "./service"

export type DeliverableRow = typeof deliverable.$inferSelect
type Viewer = { id: string; role: MemberRole }

async function activeMembers(projectId: string) {
  return db
    .select({
      userId: user.id,
      role: projectMember.role,
      name: personName(user),
      image: personImage(user),
    })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
}

export async function selectedAssignees(deliverableIds: string[]) {
  if (!deliverableIds.length) return []
  return db
    .select({
      deliverableId: deliverableAssignee.deliverableId,
      userId: deliverableAssignee.userId,
    })
    .from(deliverableAssignee)
    .where(inArray(deliverableAssignee.deliverableId, deliverableIds))
}

/** Submissions with their latest version's time and number. */
export async function submissionsFor(deliverableIds: string[]) {
  if (!deliverableIds.length) return []
  return db
    .select({
      id: submission.id,
      deliverableId: submission.deliverableId,
      submitterId: submission.submitterId,
      status: submission.status,
      latestAt: sql<
        number | null
      >`(select (extract(epoch from max(sv.submitted_at)) * 1000)::bigint from submission_version sv where sv.submission_id = "submission"."id")`.mapWith(
        (v) => (v === null || v === undefined ? null : new Date(Number(v))),
      ),
    })
    .from(submission)
    .where(inArray(submission.deliverableId, deliverableIds))
}

export type DeliverableSummary = {
  id: string
  title: string
  dueAt: Date
  instructions: string | null
  assignMode: "all_members" | "selected"
  submitted: number
  total: number
  toReview: number
  assignedToMe: boolean
  myStatus: PersonStatus | null
  myLate: boolean
}

export async function listDeliverables(
  projectId: string,
  viewer: Viewer,
  opts: { archived?: boolean } = {},
): Promise<DeliverableSummary[]> {
  const rows = await db
    .select()
    .from(deliverable)
    .where(
      and(
        eq(deliverable.projectId, projectId),
        opts.archived ? sql`${deliverable.archivedAt} is not null` : isNull(deliverable.archivedAt),
      ),
    )
    .orderBy(asc(deliverable.dueAt))
  const ids = rows.map((r) => r.id)
  const [members, selected, subs] = await Promise.all([
    activeMembers(projectId),
    selectedAssignees(ids),
    submissionsFor(ids),
  ])
  const now = new Date()
  return rows.map((d) => {
    const assignees = assigneesFor(
      d.assignMode,
      selected.filter((s) => s.deliverableId === d.id).map((s) => s.userId),
      members,
    )
    const dSubs = subs.filter((s) => s.deliverableId === d.id)
    const statuses = assignees.map((uid) =>
      personStatus(dSubs.find((s) => s.submitterId === uid) ?? null, d.dueAt, now),
    )
    const c = counts(statuses)
    const mine = dSubs.find((s) => s.submitterId === viewer.id) ?? null
    const assignedToMe = assignees.includes(viewer.id)
    return {
      id: d.id,
      title: d.title,
      dueAt: d.dueAt,
      instructions: d.instructions,
      assignMode: d.assignMode,
      ...c,
      assignedToMe,
      myStatus: assignedToMe || mine ? personStatus(mine, d.dueAt, now) : null,
      myLate: isLate(mine?.latestAt ?? null, d.dueAt),
    }
  })
}

export type Person = {
  userId: string
  name: string
  image: string | null
  former: boolean
  status: PersonStatus
  late: boolean
  submissionId: string | null
}

export async function getDeliverable(projectId: string, deliverableId: string) {
  const [d] = await db
    .select()
    .from(deliverable)
    .where(and(eq(deliverable.id, deliverableId), eq(deliverable.projectId, projectId)))
  return d ?? null
}

/** People who must submit (+ anyone who already submitted, e.g. former members). */
export async function listPeople(d: DeliverableRow): Promise<Person[]> {
  const [members, selected, subs] = await Promise.all([
    activeMembers(d.projectId),
    selectedAssignees([d.id]),
    submissionsFor([d.id]),
  ])
  const assignees = assigneesFor(
    d.assignMode,
    selected.map((s) => s.userId),
    members,
  )
  const ids = [...new Set([...assignees, ...subs.map((s) => s.submitterId)])]
  const users = ids.length
    ? await db
        .select({ id: user.id, name: personName(user), image: personImage(user) })
        .from(user)
        .where(inArray(user.id, ids))
    : []
  const activeIds = new Set(members.map((m) => m.userId))
  const now = new Date()
  return sortPeople(
    ids.map((id) => {
      const u = users.find((x) => x.id === id)
      const s = subs.find((x) => x.submitterId === id) ?? null
      return {
        userId: id,
        name: u?.name ?? "Former member",
        image: u?.image ?? null,
        former: !activeIds.has(id),
        status: personStatus(s, d.dueAt, now),
        late: isLate(s?.latestAt ?? null, d.dueAt),
        submissionId: s?.id ?? null,
      }
    }),
  )
}

export async function selectedAssigneeIds(deliverableId: string) {
  const rows = await selectedAssignees([deliverableId])
  return rows.map((r) => r.userId)
}

export type VersionWithReviews = {
  id: string
  versionNumber: number
  kind: "file" | "link"
  fileName: string | null
  fileSize: number | null
  mimeType: string | null
  linkUrl: string | null
  note: string | null
  submittedAt: Date
  late: boolean
  reviews: {
    id: string
    decision: "approved" | "needs_revision"
    comment: string | null
    createdAt: Date
    reviewerName: string
  }[]
}

/** A person's submission + versions (newest first) + reviews. Caller must check visibility. */
export async function getSubmissionThread(
  d: DeliverableRow,
  submitterId: string,
  viewer: Viewer,
): Promise<{
  submissionId: string
  status: SubmissionStatus
  versions: VersionWithReviews[]
} | null> {
  if (!canSeeSubmission(viewer, submitterId)) return null
  const [s] = await db
    .select()
    .from(submission)
    .where(and(eq(submission.deliverableId, d.id), eq(submission.submitterId, submitterId)))
  if (!s) return null
  const [versions, reviews] = await Promise.all([
    db
      .select()
      .from(submissionVersion)
      .where(eq(submissionVersion.submissionId, s.id))
      .orderBy(desc(submissionVersion.versionNumber)),
    db
      .select({
        id: submissionReview.id,
        versionId: submissionReview.versionId,
        decision: submissionReview.decision,
        comment: submissionReview.comment,
        createdAt: submissionReview.createdAt,
        reviewerName: personName(user),
      })
      .from(submissionReview)
      .innerJoin(user, eq(user.id, submissionReview.reviewerId))
      .where(eq(submissionReview.submissionId, s.id))
      .orderBy(desc(submissionReview.createdAt)),
  ])
  return {
    submissionId: s.id,
    status: s.status,
    versions: versions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      kind: v.kind,
      fileName: v.fileName,
      fileSize: v.fileSize,
      mimeType: v.mimeType,
      linkUrl: v.linkUrl,
      note: v.note,
      submittedAt: v.submittedAt,
      late: v.submittedAt > d.dueAt,
      reviews: reviews.filter((r) => r.versionId === v.id),
    })),
  }
}

/** Total stored bytes across the app (for the 8 GB cap). */
export async function storedBytes(): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${submissionVersion.fileSize}), 0)`.mapWith(Number) })
    .from(submissionVersion)
  return r?.n ?? 0
}

/** Stored bytes per project (every upload version, archived deliverables included): one query. */
export async function storedBytesByProject(projectIds: string[]): Promise<Map<string, number>> {
  if (!projectIds.length) return new Map()
  const rows = await db
    .select({
      projectId: deliverable.projectId,
      n: sql<number>`coalesce(sum(${submissionVersion.fileSize}), 0)`.mapWith(Number),
    })
    .from(submissionVersion)
    .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
    .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
    .where(inArray(deliverable.projectId, projectIds))
    .groupBy(deliverable.projectId)
  return new Map(rows.map((r) => [r.projectId, r.n]))
}

export async function searchDeliverables(projectId: string, q: string, viewer: Viewer, limit = 8) {
  const rows = await db
    .select({ id: deliverable.id, title: deliverable.title, dueAt: deliverable.dueAt })
    .from(deliverable)
    .where(
      and(
        eq(deliverable.projectId, projectId),
        isNull(deliverable.archivedAt),
        ilike(deliverable.title, `%${q.trim().replace(/[%_\\]/g, "\\$&")}%`),
      ),
    )
    .orderBy(asc(deliverable.dueAt))
    .limit(limit * 2)
  if (viewer.role !== "member") return rows.slice(0, limit)
  const visible = await listDeliverables(projectId, viewer)
  const ok = new Set(visible.filter((d) => d.assignedToMe || d.myStatus).map((d) => d.id))
  return rows.filter((r) => ok.has(r.id)).slice(0, limit)
}

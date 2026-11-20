// Pure submission-hub rules.
import type { MemberRole, ReviewDecision, SubmissionStatus } from "@/server/db/schema"

export type PersonStatus = "not_submitted" | "overdue" | "submitted" | "needs_revision" | "approved"

export const APPROVED_LOCKED = "Approved — no more changes needed."
export const NOT_ASSIGNED = "This deliverable isn't assigned to you."
export const REVISION_COMMENT_REQUIRED = "Add feedback so they know what to change."

/** Per-person status. Late/overdue are computed from dueAt, never stored. */
export function personStatus(
  sub: { status: SubmissionStatus } | null,
  dueAt: Date,
  now: Date,
): PersonStatus {
  if (!sub) return now > dueAt ? "overdue" : "not_submitted"
  return sub.status
}

/** Late = the latest version was submitted after the deadline. */
export function isLate(latestSubmittedAt: Date | null, dueAt: Date): boolean {
  return Boolean(latestSubmittedAt) && (latestSubmittedAt as Date) > dueAt
}

export type DueBadge = "due_soon" | "closed" | null

export function dueBadge(dueAt: Date, now: Date): DueBadge {
  const ms = dueAt.getTime() - now.getTime()
  if (ms < 0) return "closed"
  if (ms < 48 * 3600_000) return "due_soon"
  return null
}

export type SubmitCheck = { ok: true } | { ok: false; error: string }

/** May this person add a (new) version? Late submissions are allowed and flagged. */
export function checkSubmit(input: {
  isAssigned: boolean
  status: SubmissionStatus | null
}): SubmitCheck {
  if (!input.isAssigned) return { ok: false, error: NOT_ASSIGNED }
  if (input.status === "approved") return { ok: false, error: APPROVED_LOCKED }
  return { ok: true }
}

export function canReview(role: MemberRole) {
  return role === "leader" || role === "adviser"
}

export function staleReviewError(latestVersionNumber: number) {
  return `A newer version was submitted. Review v${latestVersionNumber} instead.`
}

export type ReviewCheck = { ok: true } | { ok: false; error: string; stale?: boolean }

/** Reviews apply to the latest version; Needs revision requires a comment. */
export function checkReview(input: {
  role: MemberRole
  versionId: string
  latestVersionId: string | null
  latestVersionNumber: number
  status: SubmissionStatus
  decision: ReviewDecision
  comment: string | null | undefined
}): ReviewCheck {
  if (!canReview(input.role)) return { ok: false, error: "You don't have permission to do that." }
  if (!input.latestVersionId) return { ok: false, error: "There's nothing to review yet." }
  if (input.versionId !== input.latestVersionId) {
    return { ok: false, error: staleReviewError(input.latestVersionNumber), stale: true }
  }
  if (input.decision === "needs_revision" && !input.comment?.trim()) {
    return { ok: false, error: REVISION_COMMENT_REQUIRED }
  }
  return { ok: true }
}

/** Who must submit: all active Member-role members, or the selected active Leaders/Members. */
export function assigneesFor(
  mode: "all_members" | "selected",
  selectedIds: string[],
  members: { userId: string; role: MemberRole }[],
): string[] {
  if (mode === "all_members") return members.filter((m) => m.role === "member").map((m) => m.userId)
  const allowed = new Set(members.filter((m) => m.role !== "adviser").map((m) => m.userId))
  return [...new Set(selectedIds)].filter((id) => allowed.has(id))
}

/** "4 / 6 submitted" counts anyone with a submission; "to review" = waiting for a decision. */
export function counts(statuses: PersonStatus[]) {
  const submitted = statuses.filter(
    (s) => s === "submitted" || s === "needs_revision" || s === "approved",
  ).length
  const toReview = statuses.filter((s) => s === "submitted").length
  return { submitted, total: statuses.length, toReview }
}

const RANK: Record<PersonStatus, number> = {
  submitted: 0,
  needs_revision: 1,
  overdue: 2,
  not_submitted: 2,
  approved: 3,
}

/** People list order: To review, Needs revision, Not submitted/Overdue, Approved; then name. */
export function sortPeople<T extends { status: PersonStatus; name: string }>(people: T[]): T[] {
  return [...people].sort((a, b) => RANK[a.status] - RANK[b.status] || a.name.localeCompare(b.name))
}

/** Files are visible only to the submitter and the project's Leaders and Advisers. */
export function canSeeSubmission(viewer: { id: string; role: MemberRole }, submitterId: string) {
  return viewer.id === submitterId || viewer.role === "leader" || viewer.role === "adviser"
}

export type PreviewKind = "image" | "pdf" | "office" | "link"

export function previewKind(v: { kind: "file" | "link"; mimeType: string | null }): PreviewKind {
  if (v.kind === "link") return "link"
  if (v.mimeType?.startsWith("image/")) return "image"
  if (v.mimeType === "application/pdf") return "pdf"
  return "office"
}

export function isDriveLink(url: string) {
  try {
    const h = new URL(url).hostname
    return h === "drive.google.com" || h === "docs.google.com"
  } catch {
    return false
  }
}

export const PERSON_STATUS_LABEL: Record<PersonStatus, string> = {
  not_submitted: "Not submitted",
  overdue: "Overdue",
  submitted: "Submitted",
  needs_revision: "Needs revision",
  approved: "Approved",
}

/** Members see "Waiting for review" instead of "Submitted". */
export function statusLabelFor(status: PersonStatus, viewerIsSubmitter: boolean) {
  return status === "submitted" && viewerIsSubmitter
    ? "Waiting for review"
    : PERSON_STATUS_LABEL[status]
}

/** Member's one action button on the list. */
export function memberAction(status: PersonStatus): "Submit" | "Revise" | "View" {
  if (status === "not_submitted" || status === "overdue") return "Submit"
  if (status === "needs_revision") return "Revise"
  return "View"
}

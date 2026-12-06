// Project role → allowed actions. Ownership rules (own task, own submission) live in
// features/<x>/service.ts. The server enforces; the UI hides what can() denies.

export const PROJECT_ROLES = ["leader", "member", "adviser"] as const
export type ProjectRole = (typeof PROJECT_ROLES)[number]
export type GlobalRole = "admin" | "user"

export const ACTIONS = [
  // project
  "project.view",
  "project.edit",
  "project.archive",
  "project.leave",
  // members
  "member.view",
  "member.viewEmail",
  "member.invite",
  "member.changeRole",
  "member.remove",
  // tasks
  "task.view",
  "task.create",
  "task.editAny",
  "task.editOwn",
  "task.markDone",
  "task.archiveAny",
  "task.assignAny",
  "task.comment",
  // deliverables & submissions
  "deliverable.view",
  "deliverable.viewAll",
  "deliverable.create",
  "deliverable.edit",
  "deliverable.archive",
  // timeline (phases & milestones)
  "timeline.edit",
  "submission.viewAll",
  "submission.review",
  "submission.submitOwn",
  // activity
  "activity.viewReviews",
  /** Team › Activity log: role changes, removals, archiving, invite changes (Leaders only). */
  "project.activityLog",
  /** Team › Settings › Export project: CSVs (and uploads) zipped in the browser (Leaders only). */
  "project.export",
  // insights & peer evaluation
  "insights.viewAll",
  "peerReview.manage",
  "peerReview.rate",
  "peerReview.viewResults",
  // reports
  "report.view",
  "report.manage",
  // meetings
  "meeting.view",
  "meeting.manage",
  "meeting.checkIn",
  /** Answer Free/Busy on a meeting proposal (Advisers too; listed separately). */
  "meeting.respond",
  /** "I can't attend" on an official meeting (Leaders/Members: Advisers don't count). */
  "meeting.cantAttend",
  /** Add, edit and remove a meeting's decisions (Leaders). */
  "meeting.decisions",
  // Ask Dueable (read-only: answers from data the role already sees)
  "assistant.ask",
  // AI co-pilot (suggestions only; a Leader confirms every change)
  "copilot.risks.view",
  "copilot.risks.act",
  "copilot.extract",
  "copilot.reportDraft",
  // project chat (everyone reads and sends; Leaders remove others' messages)
  "chat.view",
  "chat.send",
  "chat.moderate",
] as const
export type Action = (typeof ACTIONS)[number]

const LEADER: readonly Action[] = ACTIONS

const MEMBER: readonly Action[] = [
  "project.view",
  "project.leave",
  "member.view",
  "task.view",
  "task.create",
  "task.editOwn",
  "task.comment",
  "deliverable.view",
  "submission.submitOwn",
  "peerReview.rate",
  "meeting.view",
  "meeting.checkIn",
  "meeting.respond",
  "meeting.cantAttend",
  "assistant.ask",
  "chat.view",
  "chat.send",
]

const ADVISER: readonly Action[] = [
  "project.view",
  "project.leave",
  "member.view",
  "member.viewEmail",
  "task.view",
  "task.comment",
  "deliverable.view",
  "deliverable.viewAll",
  "submission.viewAll",
  "submission.review",
  "activity.viewReviews",
  "insights.viewAll",
  "peerReview.viewResults",
  "report.view",
  "meeting.view",
  "meeting.checkIn",
  "meeting.respond",
  "assistant.ask",
  "copilot.risks.view",
  "chat.view",
  "chat.send",
]

const MAP: Record<ProjectRole, ReadonlySet<Action>> = {
  leader: new Set(LEADER),
  member: new Set(MEMBER),
  adviser: new Set(ADVISER),
}

/** Can a project member with this role do this action? null/undefined = not a member. */
export function can(role: ProjectRole | null | undefined, action: Action): boolean {
  if (!role) return false
  return MAP[role].has(action)
}

/** Global (app-wide) permissions: only admin.users exists. */
export function canGlobal(role: GlobalRole | string | null | undefined, action: "admin.users") {
  return action === "admin.users" && role === "admin"
}

/** Actions that change data; refused on archived projects (except Leader restore). */
export const WRITE_ACTIONS: ReadonlySet<Action> = new Set(
  ACTIONS.filter(
    (a) =>
      !a.endsWith(".view") &&
      a !== "member.viewEmail" &&
      a !== "deliverable.viewAll" &&
      a !== "submission.viewAll" &&
      a !== "activity.viewReviews" &&
      a !== "project.activityLog" &&
      a !== "project.export" &&
      a !== "insights.viewAll" &&
      a !== "peerReview.viewResults" &&
      a !== "assistant.ask",
  ),
)

/** Can this viewer see member emails? Only Leaders and Advisers of a shared project. */
export function canSeeEmails(viewerRole: ProjectRole | null | undefined): boolean {
  return can(viewerRole, "member.viewEmail")
}

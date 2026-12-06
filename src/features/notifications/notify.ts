// Event notifications, written after the main action succeeds. Never throws; logs kinds only.
import { and, eq, isNull } from "drizzle-orm"
import { mutedFor } from "@/features/privacy/queries"
import { dropMuted } from "@/features/privacy/service"
import { assigneesFor } from "@/features/submissions/service"
import { db } from "@/server/db"
import {
  deliverableAssignee,
  notification,
  type NotificationKind,
  projectMember,
} from "@/server/db/schema"
import {
  deliverableAssignRecipients,
  leaderRecipients,
  meetingRecipients,
  type NewNotification,
  reviewRecipient,
  submissionReceivedRecipients,
  taskAssignRecipient,
} from "./service"

function logFailure(kind: NotificationKind | "lookup", e: unknown) {
  console.error(
    "[notify] failed",
    kind,
    e instanceof Error ? e.name : "unknown",
    (e as { code?: string })?.code ?? "",
  )
}

async function safely(kind: NotificationKind, fn: () => Promise<NewNotification[]>) {
  try {
    const all = await fn()
    // Muted bell groups (Account › Privacy) are never created; sign-in alerts aren't made here.
    const rows = all.length ? dropMuted(all, await mutedFor(all.map((r) => r.userId))) : all
    if (rows.length) await db.insert(notification).values(rows)
  } catch (e) {
    logFailure(kind, e)
  }
}

async function activeMembers(projectId: string) {
  return db
    .select({ userId: projectMember.userId, role: projectMember.role })
    .from(projectMember)
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
}

/** Who must submit this deliverable right now (same rule as the submissions hub). */
export async function deliverableAssigneeIds(d: {
  id: string
  projectId: string
  assignMode: "all_members" | "selected"
}): Promise<string[] | null> {
  try {
    const [members, selected] = await Promise.all([
      activeMembers(d.projectId),
      db
        .select({ userId: deliverableAssignee.userId })
        .from(deliverableAssignee)
        .where(eq(deliverableAssignee.deliverableId, d.id)),
    ])
    return assigneesFor(
      d.assignMode,
      selected.map((s) => s.userId),
      members,
    )
  } catch (e) {
    logFailure("lookup", e)
    return null
  }
}

export async function notifyTaskAssigned(input: {
  actorId: string
  projectId: string
  task: { id: string; number: number; title: string }
  before: string | null
  after: string | null
}) {
  await safely("task_assigned", async () => {
    const to = taskAssignRecipient(input.actorId, input.before, input.after)
    if (!to) return []
    return [
      {
        userId: to,
        projectId: input.projectId,
        kind: "task_assigned",
        actorId: input.actorId,
        taskId: input.task.id,
        payload: { number: input.task.number, title: input.task.title },
      },
    ]
  })
}

/** New deliverable, or people newly added on edit. `before` = [] on create; null = unknown (skip). */
export async function notifyDeliverableAssigned(input: {
  actorId: string
  deliverable: {
    id: string
    projectId: string
    title: string
    dueAt: Date
    assignMode: "all_members" | "selected"
  }
  before: string[] | null
}) {
  if (input.before === null) return
  const before = input.before
  await safely("deliverable_assigned", async () => {
    const d = input.deliverable
    const after = await deliverableAssigneeIds(d)
    if (!after) return []
    return deliverableAssignRecipients(before, after, input.actorId).map((userId) => ({
      userId,
      projectId: d.projectId,
      kind: "deliverable_assigned" as const,
      actorId: input.actorId,
      deliverableId: d.id,
      payload: { title: d.title, dueAt: d.dueAt.getTime() },
    }))
  })
}

export async function notifySubmissionReceived(input: {
  submitterId: string
  projectId: string
  deliverable: { id: string; title: string }
  submissionId: string
  version: number
}) {
  await safely("submission_received", async () => {
    const members = await activeMembers(input.projectId)
    return submissionReceivedRecipients(members, input.submitterId).map((userId) => ({
      userId,
      projectId: input.projectId,
      kind: "submission_received" as const,
      actorId: input.submitterId,
      deliverableId: input.deliverable.id,
      submissionId: input.submissionId,
      payload: { title: input.deliverable.title, version: input.version },
    }))
  })
}

export async function notifyReviewed(input: {
  reviewerId: string
  submitterId: string
  projectId: string
  deliverable: { id: string; title: string }
  submissionId: string
  decision: "approved" | "needs_revision"
}) {
  const kind = input.decision === "approved" ? "submission_approved" : "submission_needs_revision"
  await safely(kind, async () => {
    const to = reviewRecipient(input.submitterId, input.reviewerId)
    if (!to) return []
    return [
      {
        userId: to,
        projectId: input.projectId,
        kind,
        actorId: input.reviewerId,
        deliverableId: input.deliverable.id,
        submissionId: input.submissionId,
        payload: { title: input.deliverable.title },
      },
    ]
  })
}

/** Meeting scheduled / changed (time or place) / cancelled → all active members except the actor. */
export async function notifyMeeting(input: {
  kind: "meeting_scheduled" | "meeting_changed" | "meeting_cancelled"
  actorId: string
  projectId: string
  meeting: { id: string; title: string; startsAt: Date }
  change?: "time" | "place"
}) {
  await safely(input.kind, async () => {
    const members = await activeMembers(input.projectId)
    return meetingRecipients(members, input.actorId).map((userId) => ({
      userId,
      projectId: input.projectId,
      kind: input.kind,
      actorId: input.actorId,
      meetingId: input.meeting.id,
      payload: {
        title: input.meeting.title,
        startsAt: input.meeting.startsAt.getTime(),
        ...(input.change ? { change: input.change } : {}),
      },
    }))
  })
}

/** Proposal sent / times added or changed → all active members except the actor. */
export async function notifyProposal(input: {
  kind: "meeting_proposed" | "meeting_proposal_changed"
  actorId: string
  projectId: string
  proposal: { id: string; title: string }
}) {
  await safely(input.kind, async () => {
    const members = await activeMembers(input.projectId)
    return meetingRecipients(members, input.actorId).map((userId) => ({
      userId,
      projectId: input.projectId,
      kind: input.kind,
      actorId: input.actorId,
      payload: { title: input.proposal.title, proposalId: input.proposal.id },
    }))
  })
}

/** "I can't attend" → active Leaders except the sender. Title only; never the reason. */
export async function notifyCantAttend(input: {
  actorId: string
  projectId: string
  meeting: { id: string; title: string; startsAt: Date }
}) {
  await safely("meeting_cant_attend", async () => {
    const members = await activeMembers(input.projectId)
    return leaderRecipients(members, input.actorId).map((userId) => ({
      userId,
      projectId: input.projectId,
      kind: "meeting_cant_attend" as const,
      actorId: input.actorId,
      meetingId: input.meeting.id,
      payload: { title: input.meeting.title, startsAt: input.meeting.startsAt.getTime() },
    }))
  })
}

/** @mentions in project chat → each newly mentioned active member (never the author). */
export async function notifyChatMention(input: {
  actorId: string
  projectId: string
  projectName: string
  messageId: string
  recipients: string[]
}) {
  await safely("chat_mention", async () =>
    input.recipients.map((userId) => ({
      userId,
      projectId: input.projectId,
      kind: "chat_mention" as const,
      actorId: input.actorId,
      payload: { title: input.projectName, messageId: input.messageId },
    })),
  )
}

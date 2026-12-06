// "Download my data": only what this person made or was given (features/export/service.ts
// MY_DATA_COLUMNS). Never other people's emails, files or ratings about anyone.
import { and, asc, eq, isNull, or } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { type MyDataArea, PAGE_ROWS, type Row, stamp } from "@/features/export/service"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  assistantMessage,
  chatMessage,
  deliverable,
  meeting,
  meetingAttendance,
  meetingDecision,
  peerRating,
  peerReviewRound,
  project,
  projectMember,
  submission,
  submissionReview,
  submissionVersion,
  task,
  taskComment,
  user,
} from "@/server/db/schema"

const other = alias(user, "other")

type Page = { rows: Row[]; next: number | null }
function page(rows: Row[], offset: number): Page {
  const more = rows.length > PAGE_ROWS
  return { rows: more ? rows.slice(0, PAGE_ROWS) : rows, next: more ? offset + PAGE_ROWS : null }
}

/** about-you.json: the person's own profile (no ids, no other people). */
export async function aboutYou(userId: string) {
  const [u] = await db
    .select({
      name: user.name,
      nickname: user.nickname,
      email: user.email,
      image: user.image,
      avatarSource: user.avatarSource,
      avatarKey: user.avatarKey,
      createdAt: user.createdAt,
      consentedAt: user.consentedAt,
    })
    .from(user)
    .where(eq(user.id, userId))
  return u ?? null
}

export async function myDataPage(userId: string, area: MyDataArea, offset: number): Promise<Page> {
  const lim = PAGE_ROWS + 1
  switch (area) {
    case "projects": {
      const rows = await db
        .select({
          project: project.name,
          role: projectMember.role,
          joinedAt: projectMember.joinedAt,
          removedAt: projectMember.removedAt,
          archivedAt: project.archivedAt,
        })
        .from(projectMember)
        .innerJoin(project, eq(project.id, projectMember.projectId))
        .where(and(eq(projectMember.userId, userId), eq(project.isDemo, false)))
        .orderBy(asc(projectMember.joinedAt), asc(projectMember.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          role: r.role,
          joined: stamp(r.joinedAt),
          left: stamp(r.removedAt),
          project_archived: r.archivedAt ? "yes" : "no",
        })),
        offset,
      )
    }
    case "tasks": {
      const rows = await db
        .select({
          project: project.name,
          number: task.number,
          title: task.title,
          status: task.status,
          dueDate: task.dueDate,
          assigneeId: task.assigneeId,
          createdById: task.createdById,
          completedAt: task.completedAt,
        })
        .from(task)
        .innerJoin(project, eq(project.id, task.projectId))
        .where(
          and(
            isNull(task.archivedAt),
            or(eq(task.assigneeId, userId), eq(task.createdById, userId)),
          ),
        )
        .orderBy(asc(project.name), asc(task.number))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => {
          const mine = r.assigneeId === userId
          const made = r.createdById === userId
          return {
            project: r.project,
            number: r.number,
            title: r.title,
            status: r.status,
            due_date: r.dueDate,
            you_are: mine && made ? "assignee and creator" : mine ? "assignee" : "creator",
            completed: stamp(r.completedAt),
          }
        }),
        offset,
      )
    }
    case "comments": {
      const rows = await db
        .select({
          project: project.name,
          number: task.number,
          body: taskComment.body,
          createdAt: taskComment.createdAt,
        })
        .from(taskComment)
        .innerJoin(task, eq(task.id, taskComment.taskId))
        .innerJoin(project, eq(project.id, task.projectId))
        .where(and(eq(taskComment.authorId, userId), isNull(taskComment.archivedAt)))
        .orderBy(asc(taskComment.createdAt), asc(taskComment.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          task_number: r.number,
          comment: r.body,
          created: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "submissions": {
      const rows = await db
        .select({
          project: project.name,
          deliverable: deliverable.title,
          version: submissionVersion.versionNumber,
          kind: submissionVersion.kind,
          fileName: submissionVersion.fileName,
          fileSize: submissionVersion.fileSize,
          link: submissionVersion.linkUrl,
          note: submissionVersion.note,
          submittedAt: submissionVersion.submittedAt,
          status: submission.status,
        })
        .from(submissionVersion)
        .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
        .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
        .innerJoin(project, eq(project.id, deliverable.projectId))
        .where(eq(submission.submitterId, userId))
        .orderBy(asc(submissionVersion.submittedAt), asc(submissionVersion.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          deliverable: r.deliverable,
          version: r.version,
          kind: r.kind,
          file_name: r.fileName,
          file_size_bytes: r.fileSize,
          link: r.link,
          note: r.note,
          submitted: stamp(r.submittedAt),
          status: r.status,
        })),
        offset,
      )
    }
    case "reviews-of-my-submissions": {
      const rows = await db
        .select({
          project: project.name,
          deliverable: deliverable.title,
          version: submissionVersion.versionNumber,
          reviewer: personName(other),
          decision: submissionReview.decision,
          comment: submissionReview.comment,
          createdAt: submissionReview.createdAt,
        })
        .from(submissionReview)
        .innerJoin(submission, eq(submission.id, submissionReview.submissionId))
        .innerJoin(submissionVersion, eq(submissionVersion.id, submissionReview.versionId))
        .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
        .innerJoin(project, eq(project.id, deliverable.projectId))
        .innerJoin(other, eq(other.id, submissionReview.reviewerId))
        .where(eq(submission.submitterId, userId))
        .orderBy(asc(submissionReview.createdAt), asc(submissionReview.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          deliverable: r.deliverable,
          version: r.version,
          reviewer: r.reviewer,
          decision: r.decision === "approved" ? "approved" : "needs revision",
          comment: r.comment,
          reviewed: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "meetings-attended": {
      const rows = await db
        .select({
          project: project.name,
          meeting: meeting.title,
          startsAt: meeting.startsAt,
          status: meetingAttendance.status,
          checkedInAt: meetingAttendance.checkedInAt,
        })
        .from(meetingAttendance)
        .innerJoin(meeting, eq(meeting.id, meetingAttendance.meetingId))
        .innerJoin(project, eq(project.id, meeting.projectId))
        .where(and(eq(meetingAttendance.userId, userId), isNull(meeting.archivedAt)))
        .orderBy(asc(meeting.startsAt), asc(meetingAttendance.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          meeting: r.meeting,
          starts: stamp(r.startsAt),
          status: r.status,
          checked_in: stamp(r.checkedInAt),
        })),
        offset,
      )
    }
    case "decisions-i-made": {
      const rows = await db
        .select({
          project: project.name,
          meeting: meeting.title,
          text: meetingDecision.text,
          createdAt: meetingDecision.createdAt,
        })
        .from(meetingDecision)
        .innerJoin(project, eq(project.id, meetingDecision.projectId))
        .leftJoin(meeting, eq(meeting.id, meetingDecision.meetingId))
        .where(and(eq(meetingDecision.createdById, userId), isNull(meetingDecision.archivedAt)))
        .orderBy(asc(meetingDecision.createdAt), asc(meetingDecision.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          meeting: r.meeting,
          decision: r.text,
          created: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "meetings-i-created": {
      const rows = await db
        .select({
          project: project.name,
          title: meeting.title,
          startsAt: meeting.startsAt,
          endsAt: meeting.endsAt,
          location: meeting.location,
          agenda: meeting.agenda,
          minutes: meeting.minutes,
        })
        .from(meeting)
        .innerJoin(project, eq(project.id, meeting.projectId))
        .where(and(eq(meeting.createdById, userId), isNull(meeting.archivedAt)))
        .orderBy(asc(meeting.startsAt), asc(meeting.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          title: r.title,
          starts: stamp(r.startsAt),
          ends: stamp(r.endsAt),
          location: r.location,
          agenda: r.agenda,
          minutes: r.minutes,
        })),
        offset,
      )
    }
    case "chat-messages": {
      const rows = await db
        .select({
          project: project.name,
          body: chatMessage.body,
          createdAt: chatMessage.createdAt,
          editedAt: chatMessage.editedAt,
        })
        .from(chatMessage)
        .innerJoin(project, eq(project.id, chatMessage.projectId))
        .where(and(eq(chatMessage.authorId, userId), isNull(chatMessage.removedAt)))
        .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          message: r.body,
          sent: stamp(r.createdAt),
          edited: stamp(r.editedAt),
        })),
        offset,
      )
    }
    case "peer-ratings-i-gave": {
      const rows = await db
        .select({
          project: project.name,
          round: peerReviewRound.title,
          person: personName(other),
          score: peerRating.score,
          comment: peerRating.comment,
        })
        .from(peerRating)
        .innerJoin(peerReviewRound, eq(peerReviewRound.id, peerRating.roundId))
        .innerJoin(project, eq(project.id, peerReviewRound.projectId))
        .innerJoin(other, eq(other.id, peerRating.rateeId))
        .where(eq(peerRating.raterId, userId))
        .orderBy(asc(peerRating.createdAt), asc(peerRating.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          round: r.round,
          person: r.person,
          score: r.score,
          comment: r.comment,
        })),
        offset,
      )
    }
    case "ask-dueable-history": {
      const rows = await db
        .select({
          project: project.name,
          role: assistantMessage.role,
          text: assistantMessage.text,
          createdAt: assistantMessage.createdAt,
        })
        .from(assistantMessage)
        .innerJoin(project, eq(project.id, assistantMessage.projectId))
        .where(eq(assistantMessage.userId, userId))
        .orderBy(asc(assistantMessage.createdAt), asc(assistantMessage.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          project: r.project,
          from: r.role === "user" ? "you" : "Ask Dueable",
          text: r.text,
          time: stamp(r.createdAt),
        })),
        offset,
      )
    }
  }
}

export type MyFile = {
  versionId: string
  project: string
  deliverable: string
  version: number
  fileName: string
  size: number
}

/** This person's own uploaded file versions (oldest first). */
export async function myFiles(userId: string): Promise<MyFile[]> {
  const rows = await db
    .select({
      versionId: submissionVersion.id,
      project: project.name,
      deliverable: deliverable.title,
      version: submissionVersion.versionNumber,
      fileName: submissionVersion.fileName,
      size: submissionVersion.fileSize,
    })
    .from(submissionVersion)
    .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
    .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
    .innerJoin(project, eq(project.id, deliverable.projectId))
    .where(and(eq(submission.submitterId, userId), eq(submissionVersion.kind, "file")))
    .orderBy(asc(submissionVersion.submittedAt), asc(submissionVersion.id))
  return rows.map((r) => ({
    versionId: r.versionId,
    project: r.project,
    deliverable: r.deliverable,
    version: r.version,
    fileName: r.fileName ?? "file",
    size: r.size ?? 0,
  }))
}

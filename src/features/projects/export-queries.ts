// Project export (Leaders): one page of rows per area, already shaped as CSV columns
// (features/export/service.ts PROJECT_COLUMNS). Archived rows are left out; never peer ratings,
// Ask Dueable history or can't-attend reasons; removed chat messages are left out.
import { and, asc, eq, isNull } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { PAGE_ROWS, type ProjectArea, type Row, stamp } from "@/features/export/service"
import { db } from "@/server/db"
import { personName } from "@/server/db/person"
import {
  chatMessage,
  deliverable,
  meeting,
  meetingActionItem,
  meetingAttendance,
  meetingDecision,
  milestone,
  phase,
  projectMember,
  report,
  submission,
  submissionReview,
  submissionVersion,
  task,
  taskChecklistItem,
  taskComment,
  user,
} from "@/server/db/schema"

const person = alias(user, "person")
const other = alias(user, "other")
const linked = alias(task, "linked")

type Page = { rows: Row[]; next: number | null }

function page(rows: Row[], offset: number): Page {
  const more = rows.length > PAGE_ROWS
  return { rows: more ? rows.slice(0, PAGE_ROWS) : rows, next: more ? offset + PAGE_ROWS : null }
}

const yes = (b: boolean) => (b ? "yes" : "no")

export async function projectExportPage(
  projectId: string,
  area: ProjectArea,
  offset: number,
): Promise<Page> {
  const lim = PAGE_ROWS + 1
  switch (area) {
    case "members": {
      const rows = await db
        .select({
          name: user.name,
          nickname: user.nickname,
          email: user.email,
          deletedAt: user.deletedAt,
          role: projectMember.role,
          joinedAt: projectMember.joinedAt,
          removedAt: projectMember.removedAt,
        })
        .from(projectMember)
        .innerJoin(user, eq(user.id, projectMember.userId))
        .where(eq(projectMember.projectId, projectId))
        .orderBy(asc(projectMember.joinedAt), asc(projectMember.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          name: r.name,
          nickname: r.nickname,
          email: r.deletedAt ? "" : r.email,
          role: r.role,
          joined: stamp(r.joinedAt),
          left: stamp(r.removedAt),
        })),
        offset,
      )
    }
    case "tasks": {
      const rows = await db
        .select({
          number: task.number,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          assignee: personName(person),
          dueDate: task.dueDate,
          createdBy: personName(other),
          createdAt: task.createdAt,
          completedAt: task.completedAt,
        })
        .from(task)
        .leftJoin(person, eq(person.id, task.assigneeId))
        .leftJoin(other, eq(other.id, task.createdById))
        .where(and(eq(task.projectId, projectId), isNull(task.archivedAt)))
        .orderBy(asc(task.number))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          number: r.number,
          title: r.title,
          description: r.description,
          status: r.status,
          priority: r.priority,
          assignee: r.assignee,
          due_date: r.dueDate,
          created_by: r.createdBy,
          created: stamp(r.createdAt),
          completed: stamp(r.completedAt),
        })),
        offset,
      )
    }
    case "checklist-items": {
      const rows = await db
        .select({
          number: task.number,
          text: taskChecklistItem.text,
          doneAt: taskChecklistItem.doneAt,
        })
        .from(taskChecklistItem)
        .innerJoin(task, eq(task.id, taskChecklistItem.taskId))
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            isNull(taskChecklistItem.archivedAt),
          ),
        )
        .orderBy(asc(task.number), asc(taskChecklistItem.position), asc(taskChecklistItem.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          task_number: r.number,
          item: r.text,
          done: yes(Boolean(r.doneAt)),
          done_at: stamp(r.doneAt),
        })),
        offset,
      )
    }
    case "comments": {
      const rows = await db
        .select({
          number: task.number,
          author: personName(person),
          body: taskComment.body,
          createdAt: taskComment.createdAt,
        })
        .from(taskComment)
        .innerJoin(task, eq(task.id, taskComment.taskId))
        .innerJoin(person, eq(person.id, taskComment.authorId))
        .where(
          and(
            eq(task.projectId, projectId),
            isNull(task.archivedAt),
            isNull(taskComment.archivedAt),
          ),
        )
        .orderBy(asc(taskComment.createdAt), asc(taskComment.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          task_number: r.number,
          author: r.author,
          comment: r.body,
          created: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "deliverables": {
      const rows = await db
        .select({
          title: deliverable.title,
          instructions: deliverable.instructions,
          dueAt: deliverable.dueAt,
          assignMode: deliverable.assignMode,
          createdAt: deliverable.createdAt,
        })
        .from(deliverable)
        .where(and(eq(deliverable.projectId, projectId), isNull(deliverable.archivedAt)))
        .orderBy(asc(deliverable.dueAt), asc(deliverable.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          title: r.title,
          instructions: r.instructions,
          due: stamp(r.dueAt),
          assigned_to: r.assignMode === "all_members" ? "all members" : "selected members",
          created: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "submissions": {
      const rows = await db
        .select({
          deliverable: deliverable.title,
          person: personName(person),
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
        .innerJoin(person, eq(person.id, submission.submitterId))
        .where(and(eq(deliverable.projectId, projectId), isNull(deliverable.archivedAt)))
        .orderBy(asc(submissionVersion.submittedAt), asc(submissionVersion.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          deliverable: r.deliverable,
          person: r.person,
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
    case "reviews": {
      const rows = await db
        .select({
          deliverable: deliverable.title,
          person: personName(person),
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
        .innerJoin(person, eq(person.id, submission.submitterId))
        .innerJoin(other, eq(other.id, submissionReview.reviewerId))
        .where(and(eq(deliverable.projectId, projectId), isNull(deliverable.archivedAt)))
        .orderBy(asc(submissionReview.createdAt), asc(submissionReview.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          deliverable: r.deliverable,
          person: r.person,
          version: r.version,
          reviewer: r.reviewer,
          decision: r.decision === "approved" ? "approved" : "needs revision",
          comment: r.comment,
          reviewed: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "meetings": {
      const rows = await db
        .select({
          title: meeting.title,
          startsAt: meeting.startsAt,
          endsAt: meeting.endsAt,
          location: meeting.location,
          meetingUrl: meeting.meetingUrl,
          agenda: meeting.agenda,
          minutes: meeting.minutes,
          cancelledAt: meeting.cancelledAt,
        })
        .from(meeting)
        .where(and(eq(meeting.projectId, projectId), isNull(meeting.archivedAt)))
        .orderBy(asc(meeting.startsAt), asc(meeting.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          title: r.title,
          starts: stamp(r.startsAt),
          ends: stamp(r.endsAt),
          location: r.location,
          meeting_link: r.meetingUrl,
          agenda: r.agenda,
          minutes: r.minutes,
          cancelled: yes(Boolean(r.cancelledAt)),
        })),
        offset,
      )
    }
    case "attendance": {
      // Status only: can't-attend reasons are never exported.
      const rows = await db
        .select({
          meeting: meeting.title,
          startsAt: meeting.startsAt,
          person: personName(person),
          status: meetingAttendance.status,
          checkedInAt: meetingAttendance.checkedInAt,
        })
        .from(meetingAttendance)
        .innerJoin(meeting, eq(meeting.id, meetingAttendance.meetingId))
        .innerJoin(person, eq(person.id, meetingAttendance.userId))
        .where(and(eq(meeting.projectId, projectId), isNull(meeting.archivedAt)))
        .orderBy(asc(meeting.startsAt), asc(meetingAttendance.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          meeting: r.meeting,
          meeting_starts: stamp(r.startsAt),
          person: r.person,
          status: r.status,
          checked_in: stamp(r.checkedInAt),
        })),
        offset,
      )
    }
    case "decisions": {
      const rows = await db
        .select({
          meeting: meeting.title,
          text: meetingDecision.text,
          createdBy: personName(person),
          aiAssisted: meetingDecision.aiAssisted,
        })
        .from(meetingDecision)
        .leftJoin(meeting, eq(meeting.id, meetingDecision.meetingId))
        .leftJoin(person, eq(person.id, meetingDecision.createdById))
        .where(and(eq(meetingDecision.projectId, projectId), isNull(meetingDecision.archivedAt)))
        .orderBy(asc(meetingDecision.createdAt), asc(meetingDecision.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          meeting: r.meeting,
          decision: r.text,
          created_by: r.createdBy,
          ai_assisted: yes(r.aiAssisted),
        })),
        offset,
      )
    }
    case "action-items": {
      const rows = await db
        .select({
          meeting: meeting.title,
          text: meetingActionItem.text,
          owner: personName(person),
          dueDate: meetingActionItem.dueDate,
          taskNumber: linked.number,
        })
        .from(meetingActionItem)
        .innerJoin(meeting, eq(meeting.id, meetingActionItem.meetingId))
        .leftJoin(person, eq(person.id, meetingActionItem.assigneeId))
        .leftJoin(linked, eq(linked.id, meetingActionItem.taskId))
        .where(
          and(
            eq(meeting.projectId, projectId),
            isNull(meeting.archivedAt),
            isNull(meetingActionItem.archivedAt),
          ),
        )
        .orderBy(asc(meeting.startsAt), asc(meetingActionItem.position), asc(meetingActionItem.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          meeting: r.meeting,
          item: r.text,
          owner: r.owner,
          due_date: r.dueDate,
          task_number: r.taskNumber,
        })),
        offset,
      )
    }
    case "phases": {
      const rows = await db
        .select({ name: phase.name, startDate: phase.startDate, endDate: phase.endDate })
        .from(phase)
        .where(and(eq(phase.projectId, projectId), isNull(phase.archivedAt)))
        .orderBy(asc(phase.startDate), asc(phase.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({ name: r.name, start_date: r.startDate, end_date: r.endDate })),
        offset,
      )
    }
    case "milestones": {
      const rows = await db
        .select({ name: milestone.name, date: milestone.date, deliverable: deliverable.title })
        .from(milestone)
        .leftJoin(deliverable, eq(deliverable.id, milestone.deliverableId))
        .where(and(eq(milestone.projectId, projectId), isNull(milestone.archivedAt)))
        .orderBy(asc(milestone.date), asc(milestone.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({ name: r.name, date: r.date, deliverable: r.deliverable })),
        offset,
      )
    }
    case "reports": {
      const rows = await db
        .select({
          title: report.title,
          template: report.template,
          startDate: report.startDate,
          endDate: report.endDate,
          summary: report.summary,
          highlights: report.highlights,
          problems: report.problems,
          nextSteps: report.nextSteps,
          createdBy: personName(person),
          createdAt: report.createdAt,
        })
        .from(report)
        .leftJoin(person, eq(person.id, report.createdById))
        .where(and(eq(report.projectId, projectId), isNull(report.archivedAt)))
        .orderBy(asc(report.createdAt), asc(report.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          title: r.title,
          template: r.template,
          start_date: r.startDate,
          end_date: r.endDate,
          summary: r.summary,
          highlights: r.highlights,
          problems: r.problems,
          next_steps: r.nextSteps,
          created_by: r.createdBy,
          created: stamp(r.createdAt),
        })),
        offset,
      )
    }
    case "group-chat": {
      const rows = await db
        .select({
          author: personName(person),
          body: chatMessage.body,
          createdAt: chatMessage.createdAt,
          editedAt: chatMessage.editedAt,
        })
        .from(chatMessage)
        .innerJoin(person, eq(person.id, chatMessage.authorId))
        .where(and(eq(chatMessage.projectId, projectId), isNull(chatMessage.removedAt)))
        .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id))
        .limit(lim)
        .offset(offset)
      return page(
        rows.map((r) => ({
          author: r.author,
          message: r.body,
          sent: stamp(r.createdAt),
          edited: stamp(r.editedAt),
        })),
        offset,
      )
    }
  }
}

export type ExportFile = {
  versionId: string
  deliverable: string
  person: string
  version: number
  fileName: string
  size: number
}

/** Every uploaded file version in the project (oldest first), for "Data and files". */
export async function projectExportFiles(projectId: string): Promise<ExportFile[]> {
  const rows = await db
    .select({
      versionId: submissionVersion.id,
      deliverable: deliverable.title,
      person: personName(person),
      version: submissionVersion.versionNumber,
      fileName: submissionVersion.fileName,
      size: submissionVersion.fileSize,
    })
    .from(submissionVersion)
    .innerJoin(submission, eq(submission.id, submissionVersion.submissionId))
    .innerJoin(deliverable, eq(deliverable.id, submission.deliverableId))
    .innerJoin(person, eq(person.id, submission.submitterId))
    .where(
      and(
        eq(deliverable.projectId, projectId),
        isNull(deliverable.archivedAt),
        eq(submissionVersion.kind, "file"),
      ),
    )
    .orderBy(asc(submissionVersion.submittedAt), asc(submissionVersion.id))
  return rows.map((r) => ({
    versionId: r.versionId,
    deliverable: r.deliverable,
    person: r.person,
    version: r.version,
    fileName: r.fileName ?? "file",
    size: r.size ?? 0,
  }))
}

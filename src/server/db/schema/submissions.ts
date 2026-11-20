import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"
import { project } from "./projects"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

export type AssignMode = "all_members" | "selected"
export type SubmissionStatus = "submitted" | "needs_revision" | "approved"
export type ReviewDecision = "approved" | "needs_revision"

export const deliverable = pgTable(
  "deliverable",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    title: text().notNull(),
    instructions: text(),
    dueAt: timestamp(tz).notNull(),
    assignMode: text().$type<AssignMode>().default("all_members").notNull(),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("deliverable_project_idx").on(t.projectId, t.dueAt)],
)

export const deliverableAssignee = pgTable(
  "deliverable_assignee",
  {
    id: uuid().defaultRandom().primaryKey(),
    deliverableId: uuid()
      .notNull()
      .references(() => deliverable.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    createdAt: timestamp(tz).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("deliverable_assignee_uq").on(t.deliverableId, t.userId)],
)

export const submission = pgTable(
  "submission",
  {
    id: uuid().defaultRandom().primaryKey(),
    deliverableId: uuid()
      .notNull()
      .references(() => deliverable.id),
    submitterId: uuid()
      .notNull()
      .references(() => user.id),
    status: text().$type<SubmissionStatus>().default("submitted").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("submission_deliverable_submitter_uq").on(t.deliverableId, t.submitterId)],
)

export const submissionVersion = pgTable(
  "submission_version",
  {
    id: uuid().defaultRandom().primaryKey(),
    submissionId: uuid()
      .notNull()
      .references(() => submission.id),
    versionNumber: integer().notNull(),
    kind: text().$type<"file" | "link">().notNull(),
    fileKey: text(),
    fileName: text(),
    fileSize: bigint({ mode: "number" }),
    mimeType: text(),
    linkUrl: text(),
    note: text(),
    submittedAt: timestamp(tz).defaultNow().notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("submission_version_uq").on(t.submissionId, t.versionNumber)],
)

export const submissionReview = pgTable(
  "submission_review",
  {
    id: uuid().defaultRandom().primaryKey(),
    submissionId: uuid()
      .notNull()
      .references(() => submission.id),
    versionId: uuid()
      .notNull()
      .references(() => submissionVersion.id),
    reviewerId: uuid()
      .notNull()
      .references(() => user.id),
    decision: text().$type<ReviewDecision>().notNull(),
    comment: text(),
    createdAt: timestamp(tz).defaultNow().notNull(),
  },
  (t) => [index("submission_review_submission_idx").on(t.submissionId)],
)

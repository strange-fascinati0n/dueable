import {
  type AnyPgColumn,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"
import { meeting } from "./meetings"
import { project } from "./projects"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

export type TaskStatus = "todo" | "in_progress" | "for_review" | "done"
export type TaskPriority = "low" | "medium" | "high"

export const task = pgTable(
  "task",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    number: integer().notNull(),
    title: text().notNull(),
    description: text(),
    status: text().$type<TaskStatus>().default("todo").notNull(),
    priority: text().$type<TaskPriority>().default("medium").notNull(),
    assigneeId: uuid().references(() => user.id),
    /** Manila calendar day. */
    dueDate: date({ mode: "string" }),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    completedAt: timestamp(tz),
    archivedAt: timestamp(tz),
    /** Created from a meeting's notes ("From meeting: …"). */
    sourceMeetingId: uuid().references((): AnyPgColumn => meeting.id),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("task_project_number_uq").on(t.projectId, t.number),
    index("task_project_status_idx").on(t.projectId, t.status),
    index("task_assignee_idx").on(t.assigneeId),
  ],
)

export const taskChecklistItem = pgTable(
  "task_checklist_item",
  {
    id: uuid().defaultRandom().primaryKey(),
    taskId: uuid()
      .notNull()
      .references(() => task.id),
    text: text().notNull(),
    doneAt: timestamp(tz),
    position: integer().notNull(),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("task_checklist_task_idx").on(t.taskId)],
)

export const taskComment = pgTable(
  "task_comment",
  {
    id: uuid().defaultRandom().primaryKey(),
    taskId: uuid()
      .notNull()
      .references(() => task.id),
    authorId: uuid()
      .notNull()
      .references(() => user.id),
    body: text().notNull(),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("task_comment_task_idx").on(t.taskId)],
)

export const taskLink = pgTable(
  "task_link",
  {
    id: uuid().defaultRandom().primaryKey(),
    taskId: uuid()
      .notNull()
      .references(() => task.id),
    url: text().notNull(),
    label: text(),
    addedById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("task_link_task_idx").on(t.taskId)],
)

import { sql } from "drizzle-orm"
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { user } from "./auth"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

export type ProjectTemplate = "thesis" | "org_event" | "grant" | "blank"
export type MemberRole = "leader" | "member" | "adviser"

export const project = pgTable(
  "project",
  {
    id: uuid().defaultRandom().primaryKey(),
    name: text().notNull(),
    description: text(),
    /** Optional school, e.g. "PUP Manila" (trimmed, 1–80 chars). */
    school: text(),
    /** Optional section, e.g. "BSIT 3-1" (trimmed, 1–40 chars). */
    section: text(),
    template: text().$type<ProjectTemplate>().notNull(),
    inviteCode: text().notNull(),
    inviteEnabled: boolean().default(true).notNull(),
    nextTaskNumber: integer().default(1).notNull(),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    /** The shared demo project (synthetic rows, reset daily; at most one). */
    isDemo: boolean().default(false).notNull(),
    /** Manila day the demo was last reset (demo project only). */
    demoResetDay: date({ mode: "string" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("project_invite_code_uq").on(t.inviteCode),
    uniqueIndex("project_demo_uq")
      .on(t.isDemo)
      .where(sql`${t.isDemo}`),
  ],
)

export const projectMember = pgTable(
  "project_member",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    role: text().$type<MemberRole>().notNull(),
    joinedAt: timestamp(tz).defaultNow().notNull(),
    removedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("project_member_active_uq")
      .on(t.projectId, t.userId)
      .where(sql`${t.removedAt} is null`),
    index("project_member_user_idx").on(t.userId),
  ],
)

export type ActivityType =
  | "member_joined"
  | "member_left"
  | "member_removed"
  | "role_changed"
  | "task_created"
  | "task_moved"
  | "task_done"
  | "task_assigned"
  | "comment_added"
  | "deliverable_created"
  | "submission_submitted"
  | "submission_reviewed"
  | "deadline_moved"
  | "project_archived"
  | "project_restored"
  | "invite_reset"
  | "invite_turned_on"
  | "invite_turned_off"
  | "project_exported"

export const activity = pgTable(
  "activity",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    actorId: uuid()
      .notNull()
      .references(() => user.id),
    type: text().$type<ActivityType>().notNull(),
    subjectUserId: uuid().references(() => user.id),
    taskId: uuid(),
    deliverableId: uuid(),
    submissionId: uuid(),
    /** Small, non-sensitive context (titles, statuses). Never emails or file names. */
    payload: jsonb().$type<Record<string, string | number | null>>().default({}).notNull(),
    createdAt: timestamp(tz).defaultNow().notNull(),
  },
  (t) => [index("activity_project_created_idx").on(t.projectId, t.createdAt)],
)

/** Join attempts, for the 10-per-10-minutes rate limit. */
export const joinAttempt = pgTable(
  "join_attempt",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    success: boolean().default(false).notNull(),
    createdAt: timestamp(tz).defaultNow().notNull(),
  },
  (t) => [index("join_attempt_user_created_idx").on(t.userId, t.createdAt)],
)

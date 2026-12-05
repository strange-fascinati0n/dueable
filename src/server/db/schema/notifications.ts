import {
  date,
  index,
  jsonb,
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

export type NotificationKind =
  | "task_due_soon"
  | "task_overdue"
  | "deliverable_due_soon"
  | "deliverable_overdue"
  | "task_assigned"
  | "deliverable_assigned"
  | "submission_received"
  | "submission_approved"
  | "submission_needs_revision"
  | "meeting_scheduled"
  | "meeting_changed"
  | "meeting_cancelled"
  | "meeting_today"
  | "meeting_proposed"
  | "meeting_proposal_changed"
  | "meeting_cant_attend"
  | "chat_mention"
  | "new_sign_in"
  | "risk_high"

/** Titles/numbers/version/deadline as of creation. Never emails, file names or comments. */
export type NotificationPayload = {
  title?: string
  number?: number
  version?: number
  /** Task due date (Manila "YYYY-MM-DD"). */
  dueDate?: string
  /** Deliverable deadline (epoch ms). */
  dueAt?: number
  /** Meeting start (epoch ms). */
  startsAt?: number
  /** meeting_changed: what changed ("time" wins over "place"). */
  change?: "time" | "place"
  /** chat_mention: the message to scroll to (never its text). `title` is the project name. */
  messageId?: string
  /** meeting_proposed / meeting_proposal_changed: the proposal to open. */
  proposalId?: string
  /** new_sign_in: device label ("Safari on iPhone"). Never the user agent or IP. */
  device?: string
  /** risk_high: why, as computed when it first became High ("due in 2 days, still To do"). */
  reason?: string
  /** risk_high (Leaders' copy): the assignee's display name, shown as "(Ana)". */
  assignee?: string
}

/** One in-app notification for one recipient. Kept forever; the bell shows the last 30 days. */
export const notification = pgTable(
  "notification",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    /** Null for account-level items (new_sign_in); shown with "Account" in place of a project. */
    projectId: uuid().references(() => project.id),
    kind: text().$type<NotificationKind>().notNull(),
    actorId: uuid().references(() => user.id),
    taskId: uuid(),
    deliverableId: uuid(),
    submissionId: uuid(),
    meetingId: uuid(),
    payload: jsonb().$type<NotificationPayload>().default({}).notNull(),
    /** Lazy due reminders only: "<kind>:<recordId>:<deadline>", unique per user. */
    dedupeKey: text(),
    readAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("notification_user_dedupe_uq").on(t.userId, t.dedupeKey),
    index("notification_user_created_idx").on(t.userId, t.createdAt),
    index("notification_user_read_idx").on(t.userId, t.readAt),
  ],
)

/** Last Manila day the lazy due-reminder check ran for a user (at most once per day). */
export const notificationCheck = pgTable("notification_check", {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid()
    .notNull()
    .unique("notification_check_user_uq")
    .references(() => user.id),
  day: date({ mode: "string" }).notNull(),
  ...timestamps,
})

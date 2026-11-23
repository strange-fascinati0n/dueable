import { sql } from "drizzle-orm"
import {
  check,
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
import { project } from "./projects"
import { task } from "./tasks"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

/**
 * A one-off project meeting. `meetingUrl` is a pasted link or the Google Meet link.
 * Google: `googleOwnerId` = the Leader whose calendar holds (or should hold) the event;
 * owner set + no `googleEventId` = Google failed, retry from the meeting page.
 */
export const meeting = pgTable(
  "meeting",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    title: text().notNull(),
    startsAt: timestamp(tz).notNull(),
    endsAt: timestamp(tz).notNull(),
    location: text(),
    meetingUrl: text(),
    agenda: text().default("").notNull(),
    minutes: text().default("").notNull(),
    googleEventId: text(),
    googleEventLink: text(),
    googleOwnerId: uuid().references(() => user.id),
    cancelledAt: timestamp(tz),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("meeting_project_starts_idx").on(t.projectId, t.startsAt),
    check("meeting_title_len_ck", sql`char_length(${t.title}) between 1 and 100`),
    check(
      "meeting_time_ck",
      sql`${t.endsAt} > ${t.startsAt} and ${t.endsAt} - ${t.startsAt} <= interval '8 hours'`,
    ),
    check("meeting_location_len_ck", sql`coalesce(char_length(${t.location}), 0) <= 200`),
    check("meeting_agenda_len_ck", sql`char_length(${t.agenda}) <= 4000`),
    check("meeting_minutes_len_ck", sql`char_length(${t.minutes}) <= 10000`),
  ],
)

/** Stored statuses only; "absent" is computed (no row after the end). */
export type AttendanceStatus = "present" | "late" | "excused"

export const meetingAttendance = pgTable(
  "meeting_attendance",
  {
    id: uuid().defaultRandom().primaryKey(),
    meetingId: uuid()
      .notNull()
      .references(() => meeting.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    status: text().$type<AttendanceStatus>().notNull(),
    /** Set by the person's own check-in (server clock). */
    checkedInAt: timestamp(tz),
    /** Set when a Leader corrected it. */
    markedById: uuid().references(() => user.id),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("meeting_attendance_uq").on(t.meetingId, t.userId),
    check("meeting_attendance_status_ck", sql`${t.status} in ('present', 'late', 'excused')`),
  ],
)

export const meetingActionItem = pgTable(
  "meeting_action_item",
  {
    id: uuid().defaultRandom().primaryKey(),
    meetingId: uuid()
      .notNull()
      .references(() => meeting.id),
    text: text().notNull(),
    assigneeId: uuid().references(() => user.id),
    dueDate: date({ mode: "string" }),
    /** Set once converted to a task; the item is then locked. */
    taskId: uuid().references(() => task.id),
    position: integer().default(0).notNull(),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("meeting_action_item_meeting_idx").on(t.meetingId),
    check("meeting_action_item_text_len_ck", sql`char_length(${t.text}) between 1 and 120`),
  ],
)

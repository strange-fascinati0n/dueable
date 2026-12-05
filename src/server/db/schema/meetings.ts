import { sql } from "drizzle-orm"
import {
  boolean,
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

/** A decision recorded in a meeting (one line). Remove = archive (Undo un-archives). */
export const meetingDecision = pgTable(
  "meeting_decision",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    meetingId: uuid()
      .notNull()
      .references(() => meeting.id),
    text: text().notNull(),
    position: integer().default(0).notNull(),
    /** Saved from "Generate minutes with AI" (a Leader checked it before saving). */
    aiAssisted: boolean().default(false).notNull(),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("meeting_decision_meeting_idx").on(t.meetingId, t.position),
    index("meeting_decision_project_idx").on(t.projectId),
    check("meeting_decision_text_len_ck", sql`char_length(${t.text}) between 1 and 300`),
  ],
)

/**
 * A proposed meeting: 1–3 time options people answer Free/Busy. Kept apart from `meeting` so
 * rates, reports, Insights, Ask Dueable and Google read only real meetings. `meetingId` is set
 * when a Leader makes one option official; state (open/official/withdrawn/expired) is computed.
 */
export const meetingProposal = pgTable(
  "meeting_proposal",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    title: text().notNull(),
    location: text(),
    meetingUrl: text(),
    agenda: text().default("").notNull(),
    meetingId: uuid().references(() => meeting.id),
    officialOptionId: uuid(),
    withdrawnAt: timestamp(tz),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("meeting_proposal_project_idx").on(t.projectId),
    check("meeting_proposal_title_len_ck", sql`char_length(${t.title}) between 1 and 100`),
    check("meeting_proposal_location_len_ck", sql`coalesce(char_length(${t.location}), 0) <= 200`),
    check("meeting_proposal_agenda_len_ck", sql`char_length(${t.agenda}) <= 4000`),
  ],
)

/** One time option. Removing or re-timing an option archives it (its answers stay with it). */
export const meetingProposalOption = pgTable(
  "meeting_proposal_option",
  {
    id: uuid().defaultRandom().primaryKey(),
    proposalId: uuid()
      .notNull()
      .references(() => meetingProposal.id),
    startsAt: timestamp(tz).notNull(),
    endsAt: timestamp(tz).notNull(),
    position: integer().default(0).notNull(),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("meeting_proposal_option_proposal_idx").on(t.proposalId),
    check(
      "meeting_proposal_option_time_ck",
      sql`${t.endsAt} > ${t.startsAt} and ${t.endsAt} - ${t.startsAt} <= interval '8 hours'`,
    ),
  ],
)

export type ProposalAnswer = "free" | "busy"

/** A person's Free/Busy for one option. No row = "No answer". */
export const meetingProposalAnswer = pgTable(
  "meeting_proposal_answer",
  {
    id: uuid().defaultRandom().primaryKey(),
    optionId: uuid()
      .notNull()
      .references(() => meetingProposalOption.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    answer: text().$type<ProposalAnswer>().notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("meeting_proposal_answer_uq").on(t.optionId, t.userId),
    check("meeting_proposal_answer_ck", sql`${t.answer} in ('free', 'busy')`),
  ],
)

/** "I can't attend" for an official meeting: informs Leaders only; never changes attendance. */
export const meetingAbsenceNotice = pgTable(
  "meeting_absence_notice",
  {
    id: uuid().defaultRandom().primaryKey(),
    meetingId: uuid()
      .notNull()
      .references(() => meeting.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    reason: text().notNull(),
    withdrawnAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("meeting_absence_notice_uq").on(t.meetingId, t.userId),
    check("meeting_absence_notice_reason_len_ck", sql`char_length(${t.reason}) between 1 and 200`),
  ],
)

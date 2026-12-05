import { sql } from "drizzle-orm"
import {
  check,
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
import { project } from "./projects"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

/**
 * Ask Dueable questions per person per Manila day (demo: per browser session). Only counts:
 * no question or answer text is ever stored.
 */
export const assistantUsage = pgTable(
  "assistant_usage",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    /** Shared demo account only: the Better Auth session id (no FK; sessions get deleted). */
    sessionId: uuid(),
    /** Manila calendar day. */
    day: date({ mode: "string" }).notNull(),
    count: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("assistant_usage_user_day_uq")
      .on(t.userId, t.day)
      .where(sql`${t.sessionId} is null`),
    uniqueIndex("assistant_usage_session_day_uq")
      .on(t.sessionId, t.day)
      .where(sql`${t.sessionId} is not null`),
  ],
)

/** App-wide Workers AI use per UTC day (Cloudflare's free allocation resets at 00:00 UTC). */
export const assistantDaily = pgTable("assistant_daily", {
  id: uuid().defaultRandom().primaryKey(),
  day: date({ mode: "string" }).notNull().unique("assistant_daily_day_uq"),
  questions: integer().default(0).notNull(),
  /** Co-pilot calls (risk brief, meeting extract, report draft); share the same neuron budget. */
  copilotCalls: integer().default(0).notNull(),
  neurons: integer().default(0).notNull(),
  ...timestamps,
})

export type AssistantRole = "user" | "assistant"
/** A resolved "Open …" link saved with an answer (label and internal href from the server). */
export type SavedSuggestion = { label: string; href: string }

/**
 * Ask Dueable history: one conversation per person per project, visible only to that person.
 * Only successful answers are saved (with their question); the shared demo saves nothing.
 * Rows are really deleted (owner decision, an exception to "archive, don't delete"): after 90 days,
 * on "Clear my history", and when the person leaves, is removed or deletes their account.
 */
export const assistantMessage = pgTable(
  "assistant_message",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    role: text().$type<AssistantRole>().notNull(),
    text: text().notNull(),
    suggestions: jsonb().$type<SavedSuggestion[]>().default([]).notNull(),
    ...timestamps,
  },
  (t) => [
    index("assistant_message_user_project_idx").on(t.userId, t.projectId, t.createdAt),
    index("assistant_message_created_idx").on(t.createdAt),
    check("assistant_message_role_ck", sql`${t.role} in ('user', 'assistant')`),
    check("assistant_message_text_len_ck", sql`char_length(${t.text}) between 1 and 2000`),
  ],
)

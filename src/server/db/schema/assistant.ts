import { sql } from "drizzle-orm"
import { date, integer, pgTable, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"
import { user } from "./auth"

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

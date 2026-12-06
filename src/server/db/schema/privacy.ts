import { sql } from "drizzle-orm"
import { boolean, check, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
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
 * A person's privacy settings (Account › Privacy). A missing row means the defaults (all off).
 * Keyed by user_id (no separate `id`), so the correlated subquery in `personImage` can never bind
 * an unqualified "id" to this table.
 */
export const userPreference = pgTable("user_preference", {
  userId: uuid()
    .primaryKey()
    .references(() => user.id),
  /** Others see initials instead of the uploaded or Google photo. */
  hidePhoto: boolean().default(false).notNull(),
  /** Tasks assigned to this person, their name and their numbers are left out of AI calls. */
  aiOptOut: boolean().default(false).notNull(),
  /** Bell groups (features/privacy/service.ts BELL_GROUPS keys) that are not created. */
  mutedKinds: text()
    .array()
    .default(sql`'{}'::text[]`)
    .notNull(),
  ...timestamps,
})

export type ExportChoice = "my_data" | "data" | "data_and_files"

/**
 * One row per started export or "Download my data" (5 per person per Manila day). Also proves a
 * download was started before its data pages and file links are handed out.
 */
export const exportLog = pgTable(
  "export_log",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    /** Null for "Download my data". */
    projectId: uuid().references(() => project.id),
    choice: text().$type<ExportChoice>().notNull(),
    /** Manila calendar day. */
    day: date({ mode: "string" }).notNull(),
    ...timestamps,
  },
  (t) => [
    index("export_log_user_day_idx").on(t.userId, t.day),
    check("export_log_choice_ck", sql`${t.choice} in ('my_data', 'data', 'data_and_files')`),
  ],
)

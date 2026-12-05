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

export type ReportTemplate = "adviser" | "funder"

/**
 * A saved progress report: title, Manila-day range, template and the Leader's notes.
 * Numbers are never stored; they are computed live when the report is opened.
 */
export const report = pgTable(
  "report",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    title: text().notNull(),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    template: text().$type<ReportTemplate>().notNull(),
    highlights: text(),
    problems: text(),
    nextSteps: text(),
    /** Narrative summary (≤ 4,000), optionally drafted with AI and always reviewed by a Leader. */
    summary: text(),
    summaryAiAssisted: boolean().default(false).notNull(),
    /** Leader who last saved or reviewed the summary; null with a summary = not reviewed yet. */
    summaryById: uuid().references(() => user.id),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    index("report_project_idx").on(t.projectId, t.updatedAt),
    check("report_template_ck", sql`${t.template} in ('adviser', 'funder')`),
    check("report_range_ck", sql`${t.endDate} >= ${t.startDate}`),
    check("report_title_len_ck", sql`char_length(${t.title}) between 1 and 100`),
    check(
      "report_notes_len_ck",
      sql`coalesce(char_length(${t.highlights}), 0) <= 2000 and coalesce(char_length(${t.problems}), 0) <= 2000 and coalesce(char_length(${t.nextSteps}), 0) <= 2000`,
    ),
    check("report_summary_len_ck", sql`coalesce(char_length(${t.summary}), 0) <= 4000`),
  ],
)

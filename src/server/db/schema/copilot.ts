import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  date,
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
 * Today's delay-risk brief per project (Manila day): risks computed in code plus the AI's short
 * sentences (or none when AI was resting). Regenerated on Refresh; old days are kept small.
 */
export const riskBrief = pgTable(
  "risk_brief",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    /** Manila calendar day. */
    day: date({ mode: "string" }).notNull(),
    /** { risks: RiskItem[], sentences: { key, text, action }[] } (see features/copilot). */
    data: jsonb().notNull(),
    /** False when the code-only version is shown (AI resting or error). */
    ai: boolean().default(false).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("risk_brief_project_day_uq").on(t.projectId, t.day)],
)

/** "Dismiss for today": one row per person, project, Manila day and risk key. */
export const riskDismissal = pgTable(
  "risk_dismissal",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    day: date({ mode: "string" }).notNull(),
    /** Risk key, e.g. "task:<uuid>". */
    riskKey: text().notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("risk_dismissal_uq").on(t.userId, t.projectId, t.day, t.riskKey),
    check("risk_dismissal_key_len_ck", sql`char_length(${t.riskKey}) <= 80`),
  ],
)

export type CopilotFeature = "risk" | "extract" | "draft"

/** Co-pilot model calls per project, Manila day and feature (counts only; no text stored). */
export const copilotUsage = pgTable(
  "copilot_usage",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    day: date({ mode: "string" }).notNull(),
    feature: text().$type<CopilotFeature>().notNull(),
    count: integer().default(0).notNull(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("copilot_usage_project_day_feature_uq").on(t.projectId, t.day, t.feature),
    check("copilot_usage_feature_ck", sql`${t.feature} in ('risk', 'extract', 'draft')`),
  ],
)

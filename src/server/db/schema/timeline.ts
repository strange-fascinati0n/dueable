import { date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core"
import { project } from "./projects"
import { deliverable } from "./submissions"

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

/** A project phase ("Data gathering"): Manila calendar days, end ≥ start. */
export const phase = pgTable(
  "phase",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    name: text().notNull(),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }).notNull(),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("phase_project_idx").on(t.projectId, t.startDate)],
)

/** A milestone ("Final defense") on one Manila day; may link to a deliverable (click-through only). */
export const milestone = pgTable(
  "milestone",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    name: text().notNull(),
    date: date({ mode: "string" }).notNull(),
    deliverableId: uuid().references(() => deliverable.id),
    archivedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [index("milestone_project_idx").on(t.projectId, t.date)],
)

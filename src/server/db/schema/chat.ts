import { sql } from "drizzle-orm"
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core"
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
 * One message in a project's group chat. `body` keeps mentions as `@{<user uuid>}` tokens (shown with
 * the person's current name). Removed messages keep their row and text; responses never return it.
 */
export const chatMessage = pgTable(
  "chat_message",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    authorId: uuid()
      .notNull()
      .references(() => user.id),
    body: text().notNull(),
    mentions: uuid()
      .array()
      .default(sql`'{}'::uuid[]`)
      .notNull(),
    editedAt: timestamp(tz),
    removedAt: timestamp(tz),
    removedById: uuid().references(() => user.id),
    ...timestamps,
  },
  (t) => [
    index("chat_message_project_created_idx").on(t.projectId, t.createdAt),
    index("chat_message_project_updated_idx").on(t.projectId, t.updatedAt),
    index("chat_message_author_created_idx").on(t.authorId, t.createdAt),
  ],
)

/** When a person last read a project's chat (unread badge). */
export const chatRead = pgTable(
  "chat_read",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => user.id),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    lastReadAt: timestamp(tz).notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("chat_read_user_project_uq").on(t.userId, t.projectId)],
)

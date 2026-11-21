import { sql } from "drizzle-orm"
import {
  check,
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

const tz = { withTimezone: true } as const
const timestamps = {
  createdAt: timestamp(tz).defaultNow().notNull(),
  updatedAt: timestamp(tz)
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}

/** A peer-evaluation round ("Midterm peer evaluation"). One open round per project; never deleted. */
export const peerReviewRound = pgTable(
  "peer_review_round",
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id),
    title: text().notNull(),
    createdById: uuid()
      .notNull()
      .references(() => user.id),
    closedAt: timestamp(tz),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("peer_review_round_open_uq")
      .on(t.projectId)
      .where(sql`${t.closedAt} is null`),
    index("peer_review_round_project_idx").on(t.projectId, t.createdAt),
  ],
)

/** One person's rating of a teammate in a round. Rater ids never leave the server. */
export const peerRating = pgTable(
  "peer_rating",
  {
    id: uuid().defaultRandom().primaryKey(),
    roundId: uuid()
      .notNull()
      .references(() => peerReviewRound.id),
    raterId: uuid()
      .notNull()
      .references(() => user.id),
    rateeId: uuid()
      .notNull()
      .references(() => user.id),
    score: integer().notNull(),
    comment: text(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("peer_rating_round_rater_ratee_uq").on(t.roundId, t.raterId, t.rateeId),
    check("peer_rating_score_ck", sql`${t.score} between 1 and 5`),
    check("peer_rating_not_self_ck", sql`${t.raterId} <> ${t.rateeId}`),
    check("peer_rating_comment_len_ck", sql`char_length(${t.comment}) <= 500`),
  ],
)

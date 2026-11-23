import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm"
import { projectPeople } from "@/features/insights/queries"
import { db } from "@/server/db"
import { peerRating, peerReviewRound, type MemberRole } from "@/server/db/schema"
import {
  buildResults,
  eligibleIds,
  isPeerRole,
  myProgress,
  type PeerView,
  peerView,
  type Progress,
  type RateeResult,
  rateTargets,
  ratingProgress,
} from "./service"

export type RoundRow = typeof peerReviewRound.$inferSelect

export async function openRound(projectId: string): Promise<RoundRow | null> {
  const [r] = await db
    .select()
    .from(peerReviewRound)
    .where(and(eq(peerReviewRound.projectId, projectId), isNull(peerReviewRound.closedAt)))
  return r ?? null
}

export async function getRound(roundId: string): Promise<RoundRow | null> {
  const [r] = await db.select().from(peerReviewRound).where(eq(peerReviewRound.id, roundId))
  return r ?? null
}

export async function hasOpenRound(projectId: string): Promise<boolean> {
  return Boolean(await openRound(projectId))
}

/** Rater/ratee pairs for progress counts. Server only: callers return numbers, never these rows. */
async function ratingPairs(roundId: string) {
  return db
    .select({ raterId: peerRating.raterId, rateeId: peerRating.rateeId })
    .from(peerRating)
    .where(eq(peerRating.roundId, roundId))
}

/** The viewer's own ratings in a round (to prefill the rating page). */
export async function myRatings(roundId: string, raterId: string) {
  return db
    .select({ rateeId: peerRating.rateeId, score: peerRating.score, comment: peerRating.comment })
    .from(peerRating)
    .where(and(eq(peerRating.roundId, roundId), eq(peerRating.raterId, raterId)))
}

/** Results for closed rounds; rater ids are never selected. */
async function resultsFor(rounds: RoundRow[], projectId: string) {
  // Results are for Leaders/Advisers only: show "Nickname (Full name)".
  const closed = rounds.filter((r) => r.closedAt)
  if (!closed.length) return new Map<string, RateeResult[]>()
  const [rows, people] = await Promise.all([
    db
      .select({
        roundId: peerRating.roundId,
        rateeId: peerRating.rateeId,
        score: peerRating.score,
        comment: peerRating.comment,
        updatedAt: peerRating.updatedAt,
      })
      .from(peerRating)
      .where(
        inArray(
          peerRating.roundId,
          closed.map((r) => r.id),
        ),
      ),
    projectPeople(projectId, { full: true }),
  ])
  return new Map(
    closed.map((r) => [
      r.id,
      buildResults(
        r,
        rows.filter((x) => x.roundId === r.id),
        people,
      ) ?? [],
    ]),
  )
}

export type PeerSection = {
  view: PeerView
  open: { id: string; title: string; progress: Progress | null; mine: Progress | null } | null
  closed: { id: string; title: string; closedAt: Date; results: RateeResult[] | null }[]
}

/** Everything the Insights peer section shows, already filtered for the viewer's role. */
export async function peerSection(
  projectId: string,
  viewer: { id: string; role: MemberRole },
  archived: boolean,
): Promise<PeerSection> {
  const [rounds, people] = await Promise.all([
    db
      .select()
      .from(peerReviewRound)
      .where(eq(peerReviewRound.projectId, projectId))
      .orderBy(desc(peerReviewRound.createdAt)),
    projectPeople(projectId),
  ])
  const active = people.filter((p) => p.active)
  const eligible = eligibleIds(active)
  const current = rounds.find((r) => !r.closedAt) ?? null
  let progress: Progress | null = null
  let mine: Progress | null = null
  if (current) {
    const pairs = await ratingPairs(current.id)
    if (viewer.role !== "member") progress = ratingProgress(pairs, eligible)
    if (isPeerRole(viewer.role)) {
      mine = myProgress(
        pairs.filter((p) => p.raterId === viewer.id),
        rateTargets(active, viewer.id),
      )
    }
  }
  const seeResults = viewer.role !== "member"
  const results = seeResults ? await resultsFor(rounds, projectId) : null
  return {
    view: peerView({
      role: viewer.role,
      archived,
      open: Boolean(current),
      peers: eligible.length,
      mine,
    }),
    open: current ? { id: current.id, title: current.title, progress, mine } : null,
    closed: rounds
      .filter((r) => r.closedAt)
      .map((r) => ({
        id: r.id,
        title: r.title,
        closedAt: r.closedAt as Date,
        results: results?.get(r.id) ?? null,
      })),
  }
}

/**
 * Reports: scores from rounds closed inside [from, to) (UTC instants). Only ratee + score: no rater
 * ids, no comments. Callers must already have checked the viewer may see results.
 */
export async function closedRoundScores(
  projectId: string,
  range: { from: Date; to: Date },
): Promise<{ rateeId: string; score: number }[]> {
  return db
    .select({ rateeId: peerRating.rateeId, score: peerRating.score })
    .from(peerRating)
    .innerJoin(peerReviewRound, eq(peerReviewRound.id, peerRating.roundId))
    .where(
      and(
        eq(peerReviewRound.projectId, projectId),
        gte(peerReviewRound.closedAt, range.from),
        lt(peerReviewRound.closedAt, range.to),
      ),
    )
}

/** Home: the viewer's open-round progress (raters only). */
export async function homeRatePrompt(projectId: string, viewerId: string) {
  const round = await openRound(projectId)
  if (!round) return null
  const [people, pairs] = await Promise.all([projectPeople(projectId), ratingPairs(round.id)])
  const active = people.filter((p) => p.active)
  return {
    round: { title: round.title, createdAt: round.createdAt },
    mine: myProgress(
      pairs.filter((p) => p.raterId === viewerId),
      rateTargets(active, viewerId),
    ),
  }
}

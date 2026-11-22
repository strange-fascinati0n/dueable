// Pure peer-evaluation rules: who rates whom, progress, averages, anonymous results, case text.
import { formatShortDate } from "@/lib/format"
import type { MemberRole } from "@/server/db/schema"

export type PeerMember = { userId: string; role: MemberRole }
export type RoundState = { id: string; title: string; closedAt: Date | null }
export type RatingRow = {
  raterId: string
  rateeId: string
  score: number
  comment: string | null
  updatedAt: Date
}

// --- Text ------------------------------------------------------------------------------

export const NO_ROUNDS = "No peer evaluations yet."
export const NEED_TWO = "Peer evaluation needs at least two Leaders or Members."
export const NONE_OPEN = "No peer evaluation is open."
export const ARCHIVED_RATE = "This project is archived. Ratings can't be changed."
export const ALL_RATED = "You've rated everyone. You can change ratings until the round closes."
export const SCORE_ERROR = "Pick a score from 1 to 5."
export const COMMENT_ERROR = "Keep comments under 500 characters."
export const ROUND_ALREADY_OPEN = "A peer evaluation is already open."
export const ROUND_CLOSED = "This peer evaluation is closed. Ratings can't be changed."
export const ROUND_GONE = "This peer evaluation isn't available anymore."
export const NOT_RATEABLE = "You can only rate active Leaders and Members, not yourself."
export const COMMENT_HINT = "Comment (only Leaders and Advisers see this, without your name)"
export const MAX_COMMENT = 500

export const SCORE_LABEL: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "Peer evaluation – Nov 2026" (Manila month). */
export function defaultRoundTitle(now: Date): string {
  const m = new Date(now.getTime() + 8 * 3600_000)
  return `Peer evaluation – ${MONTHS[m.getUTCMonth()]} ${m.getUTCFullYear()}`
}

export const progressLine = (p: Progress) => `${p.done} of ${p.total} ratings in`
export const openRoundLine = (title: string, p: Progress) => `${title} · Open · ${progressLine(p)}`
export const RESULTS_PENDING = "Results show when the Leader closes the round."
export const resultsPendingNote = (p: Progress) => `${progressLine(p)}. ${RESULTS_PENDING}`
export const myProgressText = (p: Progress) => `${p.done} of ${p.total} rated`
export const ratedHeader = (p: Progress) =>
  `${p.done} of ${p.total} ${p.total === 1 ? "teammate" : "teammates"} rated`
export const closedLine = (title: string, closedAt: Date, now: Date) =>
  `${title} closed ${formatShortDate(closedAt, now)}.`
export const closedMeta = (closedAt: Date, now: Date) => `Closed ${formatShortDate(closedAt, now)}`
export const closeConfirmText = (title: string) =>
  `Close “${title}”? Ratings can't be changed after this.`

// --- Who rates whom --------------------------------------------------------------------

export const isPeerRole = (role: MemberRole | null | undefined) =>
  role === "leader" || role === "member"

/** Active Leaders and Members (Advisers neither rate nor get rated; removed members are gone). */
export function eligibleIds(activeMembers: PeerMember[]): string[] {
  return activeMembers.filter((m) => isPeerRole(m.role)).map((m) => m.userId)
}

/** Teammates this rater rates: every other active Leader/Member. */
export function rateTargets(activeMembers: PeerMember[], raterId: string): string[] {
  return eligibleIds(activeMembers).filter((id) => id !== raterId)
}

export type Progress = { done: number; total: number }

/** "4 of 6 ratings in": only pairs among current Leaders/Members count. */
export function ratingProgress(
  ratings: Pick<RatingRow, "raterId" | "rateeId">[],
  eligible: string[],
): Progress {
  const set = new Set(eligible)
  const n = set.size
  const done = ratings.filter(
    (r) => r.raterId !== r.rateeId && set.has(r.raterId) && set.has(r.rateeId),
  ).length
  return { done, total: n * (n - 1) }
}

/** "2 of 5 rated" for one rater. */
export function myProgress(myRatings: Pick<RatingRow, "rateeId">[], targets: string[]): Progress {
  const t = new Set(targets)
  return {
    done: new Set(myRatings.map((r) => r.rateeId).filter((id) => t.has(id))).size,
    total: t.size,
  }
}

export type SaveCheck = { ok: true } | { ok: false; error: string }

/** Server-side guard for saving ratings (Zod already checked shapes). */
export function checkSave(input: {
  round: { projectId: string; closedAt: Date | null } | null
  projectId: string
  archived: boolean
  raterRole: MemberRole
  raterId: string
  targets: string[]
  rateeIds: string[]
}): SaveCheck {
  if (!input.round || input.round.projectId !== input.projectId)
    return { ok: false, error: ROUND_GONE }
  if (input.archived) return { ok: false, error: ARCHIVED_RATE }
  if (input.round.closedAt) return { ok: false, error: ROUND_CLOSED }
  if (!isPeerRole(input.raterRole)) return { ok: false, error: NOT_RATEABLE }
  const t = new Set(input.targets)
  for (const id of input.rateeIds) {
    if (id === input.raterId || !t.has(id)) return { ok: false, error: NOT_RATEABLE }
  }
  return { ok: true }
}

/** Client card check: blank card is skipped; a comment needs a score; comment ≤ 500. */
export function cardError(card: { score: number | null; comment: string }): string | null {
  if (card.comment.trim().length > MAX_COMMENT) return COMMENT_ERROR
  if (card.score === null) return card.comment.trim() ? SCORE_ERROR : null
  if (!Number.isInteger(card.score) || card.score < 1 || card.score > 5) return SCORE_ERROR
  return null
}

// --- Results (Leaders & Advisers, closed rounds only) ----------------------------------

/** One decimal: "Average 4.3 · 5 ratings", "Average 4.0 · 1 rating", "No ratings". */
export function formatAverage(scores: number[]): string {
  if (!scores.length) return "No ratings"
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length
  return `Average ${(Math.round(avg * 10) / 10).toFixed(1)} · ${scores.length} ${scores.length === 1 ? "rating" : "ratings"}`
}

export type ResultPerson = {
  userId: string
  name: string
  role: MemberRole | null
  active: boolean
}
export type RateeResult = {
  userId: string
  name: string
  former: boolean
  count: number
  text: string
  /** Comment texts only, newest first. No rater, no score. */
  comments: string[]
}

/**
 * Per-ratee averages and anonymous comments. Null while the round is open (hidden from everyone).
 * Shows current Leaders/Members (even with 0 ratings) and removed people who were rated; hides
 * people who are now Advisers. Ratings from removed raters still count.
 */
export function buildResults(
  round: { closedAt: Date | null },
  ratings: Omit<RatingRow, "raterId">[],
  people: ResultPerson[],
): RateeResult[] | null {
  if (!round.closedAt) return null
  const rated = new Set(ratings.map((r) => r.rateeId))
  return people
    .filter((p) => (p.active ? isPeerRole(p.role) : rated.has(p.userId)))
    .map((p) => {
      const mine = ratings.filter((r) => r.rateeId === p.userId)
      return {
        userId: p.userId,
        name: p.name,
        former: !p.active,
        count: mine.length,
        text: formatAverage(mine.map((r) => r.score)),
        comments: mine
          .filter((r) => r.comment?.trim())
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map((r) => r.comment!.trim()),
      }
    })
    .sort((a, b) => Number(a.former) - Number(b.former) || a.name.localeCompare(b.name))
}

// --- Which text / controls show (Insights peer section) --------------------------------

export type PeerView = {
  /** Leader, writable, no open round, ≥ 2 peers. */
  canStart: boolean
  /** Leader with < 2 peers sees NEED_TWO instead of the Start button. */
  needTwo: boolean
  /** Open round: Leaders & Advisers see the progress line + note; Leaders can close. */
  showProgress: boolean
  canClose: boolean
  /** Rater (Leader/Member) with an open round, writable. */
  showRateButton: boolean
  allRated: boolean
  /** Leaders & Advisers see closed-round results; Members see a "closed" line only. */
  showResults: boolean
}

export function peerView(input: {
  role: MemberRole
  archived: boolean
  open: boolean
  peers: number
  mine: Progress | null
}): PeerView {
  const { role, archived, open, peers, mine } = input
  const leader = role === "leader"
  const rater = isPeerRole(role)
  const allRated = Boolean(rater && open && mine && mine.total > 0 && mine.done >= mine.total)
  return {
    canStart: leader && !archived && !open && peers >= 2,
    needTwo: leader && !archived && !open && peers < 2,
    showProgress: open && role !== "member",
    canClose: leader && !archived && open,
    showRateButton: rater && !archived && open && !allRated && (mine?.total ?? 0) > 0,
    allRated: allRated && !archived,
    showResults: role !== "member",
  }
}

/** Home "Needs your attention": a rater with unrated teammates in an open round. */
export function rateAttention(input: {
  role: MemberRole
  archived: boolean
  round: { title: string; createdAt: Date } | null
  mine: Progress | null
}): { title: string; context: string; when: number } | null {
  const { role, archived, round, mine } = input
  if (!round || archived || !isPeerRole(role) || !mine || mine.done >= mine.total) return null
  return { title: "Rate your teammates", context: round.title, when: round.createdAt.getTime() }
}

import { describe, expect, it } from "vitest"
import { saveRatingsInput, startRoundInput } from "./schema"
import {
  ARCHIVED_RATE,
  buildResults,
  cardError,
  checkSave,
  closedLine,
  COMMENT_ERROR,
  defaultRoundTitle,
  eligibleIds,
  formatAverage,
  myProgress,
  myProgressText,
  NOT_RATEABLE,
  openRoundLine,
  peerView,
  rateAttention,
  ratedHeader,
  rateTargets,
  ratingProgress,
  resultsPendingNote,
  ROUND_CLOSED,
  ROUND_GONE,
  SCORE_ERROR,
  type RatingRow,
} from "./service"

const L = "leader-carlo"
const A = "member-ana"
const B = "member-ben"
const ADV = "adviser-cruz"
const active = [
  { userId: L, role: "leader" as const },
  { userId: A, role: "member" as const },
  { userId: B, role: "member" as const },
  { userId: ADV, role: "adviser" as const },
]
const r = (
  raterId: string,
  rateeId: string,
  score: number,
  comment: string | null = null,
  at = 0,
): RatingRow => ({
  raterId,
  rateeId,
  score,
  comment,
  updatedAt: new Date(at),
})

describe("who rates whom", () => {
  it("Leaders and Members, not Advisers, not self, not removed", () => {
    expect(eligibleIds(active)).toEqual([L, A, B])
    expect(rateTargets(active, A)).toEqual([L, B])
    expect(rateTargets(active, ADV)).toEqual([L, A, B]) // caller refuses Advisers via checkSave
  })

  it("checkSave: open round in this project, active rater, valid ratees", () => {
    const base = {
      round: { projectId: "p", closedAt: null },
      projectId: "p",
      archived: false,
      raterRole: "member" as const,
      raterId: A,
      targets: rateTargets(active, A),
      rateeIds: [L, B],
    }
    expect(checkSave(base)).toEqual({ ok: true })
    expect(checkSave({ ...base, round: null })).toEqual({ ok: false, error: ROUND_GONE })
    expect(checkSave({ ...base, round: { projectId: "other", closedAt: null } })).toEqual({
      ok: false,
      error: ROUND_GONE,
    })
    expect(checkSave({ ...base, round: { projectId: "p", closedAt: new Date() } })).toEqual({
      ok: false,
      error: ROUND_CLOSED,
    })
    expect(checkSave({ ...base, archived: true })).toEqual({ ok: false, error: ARCHIVED_RATE })
    expect(checkSave({ ...base, rateeIds: [A] })).toEqual({ ok: false, error: NOT_RATEABLE })
    expect(checkSave({ ...base, rateeIds: [ADV] })).toEqual({ ok: false, error: NOT_RATEABLE })
    expect(checkSave({ ...base, rateeIds: ["removed"] })).toEqual({
      ok: false,
      error: NOT_RATEABLE,
    })
    expect(checkSave({ ...base, raterRole: "adviser" })).toEqual({ ok: false, error: NOT_RATEABLE })
  })
})

describe("progress", () => {
  it("'4 of 6 ratings in' recomputes when someone is removed", () => {
    const ratings = [r(L, A, 5), r(L, B, 4), r(A, L, 4), r(A, B, 3), r("gone", A, 2)]
    const p = ratingProgress(ratings, eligibleIds(active))
    expect(p).toEqual({ done: 4, total: 6 })
    expect(openRoundLine("Midterm peer evaluation", p)).toBe(
      "Midterm peer evaluation · Open · 4 of 6 ratings in",
    )
    expect(resultsPendingNote(p)).toBe(
      "4 of 6 ratings in. Results show when the Leader closes the round.",
    )
    // Ben removed → pairs among Carlo & Ana only
    const after = ratingProgress(ratings, [L, A])
    expect(after).toEqual({ done: 2, total: 2 })
  })

  it("'2 of 5 rated' for one rater", () => {
    const mine = myProgress([{ rateeId: L }], rateTargets(active, A))
    expect(mine).toEqual({ done: 1, total: 2 })
    expect(myProgressText(mine)).toBe("1 of 2 rated")
    expect(ratedHeader({ done: 3, total: 5 })).toBe("3 of 5 teammates rated")
    expect(ratedHeader({ done: 0, total: 1 })).toBe("0 of 1 teammate rated")
  })
})

describe("averages and results", () => {
  it("one decimal, singular, none", () => {
    expect(formatAverage([4, 5, 4])).toBe("Average 4.3 · 3 ratings")
    expect(formatAverage([4])).toBe("Average 4.0 · 1 rating")
    expect(formatAverage([])).toBe("No ratings")
  })

  const people = [
    { userId: L, name: "Carlo", role: "leader" as const, active: true },
    { userId: A, name: "Ana", role: "member" as const, active: true },
    { userId: B, name: "Ben", role: "member" as const, active: true },
    { userId: ADV, name: "Cruz", role: "adviser" as const, active: true },
    { userId: "gone", name: "Paolo", role: null, active: false },
  ]
  const ratings = [
    r(L, A, 5, "Great work", 1),
    r(B, A, 4, "  Always on time ", 3),
    r("gone", A, 3, null, 2),
    r(A, ADV, 2, "was rated before role change", 1),
    r(A, "gone", 4, null, 1),
  ]

  it("hidden while open", () => {
    expect(buildResults({ closedAt: null }, ratings, people)).toBeNull()
  })

  it("anonymous: no rater ids, comments newest first; advisers hidden; former rated shown", () => {
    const res = buildResults({ closedAt: new Date() }, ratings, people)!
    expect(res.map((x) => [x.name, x.text, x.former])).toEqual([
      ["Ana", "Average 4.0 · 3 ratings", false],
      ["Ben", "No ratings", false],
      ["Carlo", "No ratings", false],
      ["Paolo", "Average 4.0 · 1 rating", true],
    ])
    expect(res[0].comments).toEqual(["Always on time", "Great work"])
    for (const x of res)
      expect(Object.keys(x).sort()).toEqual([
        "comments",
        "count",
        "former",
        "name",
        "text",
        "userId",
      ])
    expect(JSON.stringify(res)).not.toContain("raterId")
  })
})

describe("case text and controls", () => {
  const none = { archived: false, open: false, peers: 3, mine: null }
  it("no rounds: Leader can start; others text only; < 2 peers shows the note", () => {
    expect(peerView({ role: "leader", ...none }).canStart).toBe(true)
    expect(peerView({ role: "member", ...none }).canStart).toBe(false)
    expect(peerView({ role: "adviser", ...none }).canStart).toBe(false)
    const lone = peerView({ role: "leader", ...none, peers: 1 })
    expect([lone.canStart, lone.needTwo]).toEqual([false, true])
  })

  it("open round per role", () => {
    const open = { archived: false, open: true, peers: 3 }
    const leader = peerView({ role: "leader", ...open, mine: { done: 1, total: 2 } })
    expect([leader.showProgress, leader.canClose, leader.showRateButton, leader.canStart]).toEqual([
      true,
      true,
      true,
      false,
    ])
    const member = peerView({ role: "member", ...open, mine: { done: 2, total: 5 } })
    expect([member.showProgress, member.canClose, member.showRateButton, member.allRated]).toEqual([
      false,
      false,
      true,
      false,
    ])
    const done = peerView({ role: "member", ...open, mine: { done: 2, total: 2 } })
    expect([done.showRateButton, done.allRated]).toEqual([false, true])
    const adviser = peerView({ role: "adviser", ...open, mine: null })
    expect([adviser.showProgress, adviser.canClose, adviser.showRateButton]).toEqual([
      true,
      false,
      false,
    ])
  })

  it("archived: no buttons", () => {
    const v = peerView({
      role: "leader",
      archived: true,
      open: true,
      peers: 3,
      mine: { done: 0, total: 2 },
    })
    expect([v.canClose, v.showRateButton, v.canStart]).toEqual([false, false, false])
  })

  it("results only for Leaders and Advisers", () => {
    expect(peerView({ role: "member", ...none }).showResults).toBe(false)
    expect(peerView({ role: "adviser", ...none }).showResults).toBe(true)
  })

  it("closed line, default title", () => {
    const closed = new Date("2026-11-28T04:00:00Z")
    expect(closedLine("Midterm peer evaluation", closed, new Date("2026-11-29T00:00:00Z"))).toBe(
      "Midterm peer evaluation closed Nov 28.",
    )
    expect(defaultRoundTitle(new Date("2026-11-21T02:00:00Z"))).toBe("Peer evaluation – Nov 2026")
    expect(defaultRoundTitle(new Date("2026-11-30T17:00:00Z"))).toBe("Peer evaluation – Dec 2026") // Manila
  })
})

describe("Home attention item", () => {
  const round = { title: "Midterm peer evaluation", createdAt: new Date(1000) }
  it("only for raters with unrated teammates in an open round", () => {
    expect(
      rateAttention({ role: "member", archived: false, round, mine: { done: 1, total: 2 } }),
    ).toEqual({
      title: "Rate your teammates",
      context: "Midterm peer evaluation",
      when: 1000,
    })
    expect(
      rateAttention({ role: "member", archived: false, round, mine: { done: 2, total: 2 } }),
    ).toBeNull()
    expect(rateAttention({ role: "adviser", archived: false, round, mine: null })).toBeNull()
    expect(rateAttention({ role: "leader", archived: false, round: null, mine: null })).toBeNull()
    expect(
      rateAttention({ role: "leader", archived: true, round, mine: { done: 0, total: 2 } }),
    ).toBeNull()
  })
})

describe("validation", () => {
  it("cards and inputs", () => {
    expect(cardError({ score: null, comment: "" })).toBeNull()
    expect(cardError({ score: null, comment: "Nice" })).toBe(SCORE_ERROR)
    expect(cardError({ score: 3, comment: "x".repeat(501) })).toBe(COMMENT_ERROR)
    expect(cardError({ score: 5, comment: "" })).toBeNull()
    const id = "4b6f2b0e-8d2a-4c1e-9a55-0d5c3c6f9a11"
    const ok = saveRatingsInput.safeParse({
      roundId: id,
      ratings: [{ rateeId: id, score: 4, comment: "  " }],
    })
    expect(ok.success && ok.data.ratings[0].comment).toBeNull()
    const bad = saveRatingsInput.safeParse({ roundId: id, ratings: [{ rateeId: id, score: 6 }] })
    expect(bad.success ? null : bad.error.issues[0].message).toBe(SCORE_ERROR)
    const long = saveRatingsInput.safeParse({
      roundId: id,
      ratings: [{ rateeId: id, score: 3, comment: "x".repeat(501) }],
    })
    expect(long.success ? null : long.error.issues[0].message).toBe(COMMENT_ERROR)
    expect(startRoundInput.safeParse({ projectId: id, title: " " }).success).toBe(false)
    expect(startRoundInput.safeParse({ projectId: id, title: "x".repeat(81) }).success).toBe(false)
  })
})

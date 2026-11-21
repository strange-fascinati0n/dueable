"use server"

import { and, eq, isNull, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import type { z } from "zod"
import { projectPeople } from "@/features/insights/queries"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { peerRating, peerReviewRound } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { getRound, openRound } from "./queries"
import { closeRoundInput, saveRatingsInput, startRoundInput } from "./schema"
import {
  checkSave,
  eligibleIds,
  NEED_TWO,
  rateTargets,
  ROUND_ALREADY_OPEN,
  ROUND_CLOSED,
  ROUND_GONE,
} from "./service"

function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error.issues[0]?.message ?? "Please check the form.")
  return r.data
}

function refresh(projectId: string) {
  revalidatePath(`/p/${projectId}`, "layout")
}

const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } }
  return err?.code === "23505" || err?.cause?.code === "23505"
}

export async function startRound(
  input: z.input<typeof startRoundInput>,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const data = parse(startRoundInput, input)
    const ctx = await requireProjectAction(data.projectId, "peerReview.manage")
    if (await openRound(data.projectId)) throw new ActionError(ROUND_ALREADY_OPEN)
    const people = await projectPeople(data.projectId)
    if (eligibleIds(people.filter((p) => p.active)).length < 2) throw new ActionError(NEED_TWO)
    try {
      const [row] = await db
        .insert(peerReviewRound)
        .values({ projectId: data.projectId, title: data.title, createdById: ctx.user.id })
        .returning({ id: peerReviewRound.id })
      refresh(data.projectId)
      return { id: row.id }
    } catch (e) {
      if (isUniqueViolation(e)) throw new ActionError(ROUND_ALREADY_OPEN)
      throw e
    }
  })
}

export async function closeRound(input: { roundId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(closeRoundInput, input)
    const round = await getRound(data.roundId)
    if (!round) throw new ActionError(ROUND_GONE)
    await requireProjectAction(round.projectId, "peerReview.manage")
    if (round.closedAt) throw new ActionError(ROUND_CLOSED)
    await db
      .update(peerReviewRound)
      .set({ closedAt: new Date() })
      .where(and(eq(peerReviewRound.id, round.id), isNull(peerReviewRound.closedAt)))
    refresh(round.projectId)
  })
}

export async function saveRatings(
  input: z.input<typeof saveRatingsInput>,
): Promise<ActionResult<{ saved: number }>> {
  return runAction(async () => {
    const data = parse(saveRatingsInput, input)
    const round = await getRound(data.roundId)
    if (!round) throw new ActionError(ROUND_GONE)
    const ctx = await requireProjectAction(round.projectId, "peerReview.rate")
    const people = await projectPeople(round.projectId)
    // One row per teammate (last one wins) so the upsert never touches a row twice.
    const byRatee = new Map(data.ratings.map((r) => [r.rateeId, r]))
    const check = checkSave({
      round,
      projectId: round.projectId,
      archived: Boolean(ctx.project.archivedAt),
      raterRole: ctx.role,
      raterId: ctx.user.id,
      targets: rateTargets(
        people.filter((p) => p.active),
        ctx.user.id,
      ),
      rateeIds: [...byRatee.keys()],
    })
    if (!check.ok) throw new ActionError(check.error)
    await db
      .insert(peerRating)
      .values(
        [...byRatee.values()].map((r) => ({
          roundId: round.id,
          raterId: ctx.user.id,
          rateeId: r.rateeId,
          score: r.score,
          comment: r.comment,
        })),
      )
      .onConflictDoUpdate({
        target: [peerRating.roundId, peerRating.raterId, peerRating.rateeId],
        set: {
          score: sql`excluded.score`,
          comment: sql`excluded.comment`,
          updatedAt: new Date(),
        },
      })
    refresh(round.projectId)
    return { saved: byRatee.size }
  })
}

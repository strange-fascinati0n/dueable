import { z } from "zod"
import { COMMENT_ERROR, MAX_COMMENT, SCORE_ERROR } from "./service"

export const startRoundInput = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(1, "Add a title.").max(80, "Keep the title under 80 characters."),
})

export const closeRoundInput = z.object({ roundId: z.uuid() })

export const ratingInput = z.object({
  rateeId: z.uuid(),
  score: z.number({ error: SCORE_ERROR }).int(SCORE_ERROR).min(1, SCORE_ERROR).max(5, SCORE_ERROR),
  comment: z
    .string()
    .trim()
    .max(MAX_COMMENT, COMMENT_ERROR)
    .nullish()
    .transform((v) => (v ? v : null)),
})

export const saveRatingsInput = z.object({
  roundId: z.uuid(),
  ratings: z.array(ratingInput).min(1, SCORE_ERROR).max(100),
})

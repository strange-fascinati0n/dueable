import { z } from "zod"
import { MAX_QUESTION } from "./service"

export const statusInput = z.object({ projectId: z.uuid() })

/** Earlier turns are read from the database on the server, never taken from the browser. */
export const askInput = z.object({
  projectId: z.uuid(),
  question: z.string().trim().min(1).max(MAX_QUESTION),
})
export type AskInput = z.input<typeof askInput>

/** `before`: the oldest message id the panel already shows ("Load earlier"). */
export const historyInput = z.object({
  projectId: z.uuid(),
  before: z.uuid().optional(),
})

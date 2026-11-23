import { z } from "zod"
import { MAX_QUESTION, MAX_TURN_TEXT, MAX_TURNS } from "./service"

export const statusInput = z.object({ projectId: z.uuid() })

export const askInput = z.object({
  projectId: z.uuid(),
  question: z.string().trim().min(1).max(MAX_QUESTION),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(MAX_TURN_TEXT),
      }),
    )
    .max(MAX_TURNS),
})
export type AskInput = z.input<typeof askInput>

import { z } from "zod"

// Raw bodies carry mention tokens (`@{uuid}` ≈ 39 chars each), so the raw cap is generous; the
// 2,000 shown-character rule is checked in the action with people's names.
const body = z.string().max(20_000)

export const sendInput = z.object({ projectId: z.uuid(), body })
export const editInput = z.object({ messageId: z.uuid(), body })
export const messageIdInput = z.object({ messageId: z.uuid() })
export const projectIdInput = z.object({ projectId: z.uuid() })
export const earlierInput = z.object({
  projectId: z.uuid(),
  /** Oldest loaded message (epoch ms + id breaks ties). */
  beforeMs: z.number().int().nonnegative(),
  beforeId: z.uuid(),
})
export const pollQuery = z.object({
  projectId: z.uuid(),
  after: z.coerce.number().int().nonnegative(),
})

import { db } from "@/server/db"
import { activity, type ActivityType } from "@/server/db/schema"

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type ActivityInput = {
  projectId: string
  actorId: string
  type: ActivityType
  subjectUserId?: string | null
  taskId?: string | null
  deliverableId?: string | null
  submissionId?: string | null
  payload?: Record<string, string | number | null>
}

/** Append an activity row (inside the caller's transaction when given). */
export async function recordActivity(input: ActivityInput, tx?: Tx) {
  await (tx ?? db).insert(activity).values({ ...input, payload: input.payload ?? {} })
}

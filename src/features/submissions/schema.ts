import { z } from "zod"

export const deliverableFields = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the deliverable a title.")
    .max(100, "Use 100 characters or fewer."),
  instructions: z
    .string()
    .trim()
    .max(2000, "Use 2,000 characters or fewer.")
    .optional()
    .transform((v) => v || null),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a due date."),
  dueTime: z.string().regex(/^\d{2}:\d{2}$/, "Pick a due time."),
  assignMode: z.enum(["all_members", "selected"]),
  assigneeIds: z.array(z.uuid()).default([]),
})

export const createDeliverableInput = deliverableFields.extend({ projectId: z.uuid() })
export const updateDeliverableInput = deliverableFields.extend({ deliverableId: z.uuid() })
export const archiveDeliverableInput = z.object({ deliverableId: z.uuid(), archived: z.boolean() })

export const uploadRequestInput = z.object({
  deliverableId: z.uuid(),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(200),
  size: z.number().int().positive(),
})

export const submitFileInput = z.object({
  deliverableId: z.uuid(),
  key: z.string().max(200),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().max(200),
  note: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
})

export const submitLinkInput = z.object({
  deliverableId: z.uuid(),
  url: z.string().max(2000),
  note: z.string().trim().max(500, "Use 500 characters or fewer.").optional(),
})

export const reviewInput = z.object({
  submissionId: z.uuid(),
  versionId: z.uuid(),
  decision: z.enum(["approved", "needs_revision"]),
  comment: z.string().trim().max(2000, "Use 2,000 characters or fewer.").optional(),
})

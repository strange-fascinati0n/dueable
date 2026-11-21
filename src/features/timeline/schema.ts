import { z } from "zod"

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")

export const END_BEFORE_START = "The end date can't be before the start date."

export const phaseFields = z
  .object({
    name: z.string().trim().min(1, "Give the phase a name.").max(60, "Use 60 characters or fewer."),
    startDate: day,
    endDate: day,
  })
  .refine((v) => v.endDate >= v.startDate, { message: END_BEFORE_START, path: ["endDate"] })

export const createPhaseInput = phaseFields.and(z.object({ projectId: z.uuid() }))
export const updatePhaseInput = phaseFields.and(z.object({ phaseId: z.uuid() }))

export const milestoneFields = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give the milestone a name.")
    .max(80, "Use 80 characters or fewer."),
  date: day,
  deliverableId: z.uuid().nullable().default(null),
})

export const createMilestoneInput = milestoneFields.extend({ projectId: z.uuid() })
export const updateMilestoneInput = milestoneFields.extend({ milestoneId: z.uuid() })

export const archivePhaseInput = z.object({ phaseId: z.uuid(), archived: z.boolean() })
export const archiveMilestoneInput = z.object({ milestoneId: z.uuid(), archived: z.boolean() })

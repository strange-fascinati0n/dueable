import { z } from "zod"
import {
  checkRange,
  cleanNote,
  MAX_NOTE,
  MAX_TITLE,
  NOTE_TOO_LONG,
  TEMPLATES,
  TITLE_REQUIRED,
  TITLE_TOO_LONG,
} from "./service"

const note = z
  .string()
  .max(MAX_NOTE, NOTE_TOO_LONG)
  .nullish()
  .transform((v) => cleanNote(v))

const range = {
  from: z.string(),
  to: z.string(),
}

/** Range + template (preview and unsaved view). */
export const rangeInput = z
  .object({ projectId: z.uuid(), ...range, template: z.enum(TEMPLATES) })
  .superRefine((v, ctx) => {
    const err = checkRange(v.from, v.to)
    if (err) ctx.addIssue({ code: "custom", message: err, path: ["to"] })
  })

const reportFields = {
  title: z.string().trim().min(1, TITLE_REQUIRED).max(MAX_TITLE, TITLE_TOO_LONG),
  ...range,
  template: z.enum(TEMPLATES),
  highlights: note,
  problems: note,
  nextSteps: note,
  /** Narrative summary (optional; may be an AI draft the Leader reviewed). */
  summary: z
    .string()
    .max(4000, "Keep the summary under 4,000 characters.")
    .nullish()
    .transform((v) => cleanNote(v)),
  summaryAiAssisted: z.boolean().optional().default(false),
}

function refineRange(v: { from: string; to: string }, ctx: z.RefinementCtx) {
  const err = checkRange(v.from, v.to)
  if (err) ctx.addIssue({ code: "custom", message: err, path: ["to"] })
}

export const createReportInput = z
  .object({ projectId: z.uuid(), ...reportFields })
  .superRefine(refineRange)

export const updateReportInput = z
  .object({ projectId: z.uuid(), reportId: z.uuid(), ...reportFields })
  .superRefine(refineRange)

export const reportRef = z.object({ projectId: z.uuid(), reportId: z.uuid() })

export type CreateReportInput = z.input<typeof createReportInput>
export type UpdateReportInput = z.input<typeof updateReportInput>

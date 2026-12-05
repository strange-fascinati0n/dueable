import { z } from "zod"
import {
  AGENDA_TOO_LONG,
  CORRECTION_CHOICES,
  ITEM_REQUIRED,
  ITEM_TOO_LONG,
  LOCATION_TOO_LONG,
  MAX_AGENDA,
  MAX_ITEM,
  MAX_LOCATION,
  MAX_MINUTES,
  MAX_TITLE,
  MINUTES_TOO_LONG,
  TITLE_REQUIRED,
  TITLE_TOO_LONG,
} from "./service"
import { MAX_OPTIONS, TOO_MANY_OPTIONS } from "./proposals"

const day = z.string().max(10)
const time = z.string().max(5)

/** Form fields; times and the link are checked by meetingTimes/checkMeetingLink in the action. */
const meetingFields = {
  title: z.string().trim().min(1, TITLE_REQUIRED).max(MAX_TITLE, TITLE_TOO_LONG),
  day,
  start: time,
  end: time,
  location: z.string().max(MAX_LOCATION, LOCATION_TOO_LONG).nullish(),
  meetingUrl: z.string().max(2000).nullish(),
  agenda: z.string().max(MAX_AGENDA, AGENDA_TOO_LONG).default(""),
}

export const createMeetingInput = z.object({
  projectId: z.uuid(),
  ...meetingFields,
  createGoogleMeet: z.boolean().default(false),
  /** Make official: the proposal and the option picked (both or neither). */
  proposalId: z.uuid().optional(),
  optionId: z.uuid().optional(),
})

export const updateMeetingInput = z.object({
  projectId: z.uuid(),
  meetingId: z.uuid(),
  ...meetingFields,
})

export const meetingRef = z.object({ projectId: z.uuid(), meetingId: z.uuid() })

export const cancelInput = meetingRef.extend({ cancelled: z.boolean() })

export const attendanceInput = meetingRef.extend({
  userId: z.uuid(),
  status: z.enum(CORRECTION_CHOICES),
})

export const minutesInput = meetingRef.extend({
  minutes: z.string().max(MAX_MINUTES, MINUTES_TOO_LONG),
})

export const actionItemInput = meetingRef.extend({
  text: z.string().trim().min(1, ITEM_REQUIRED).max(MAX_ITEM, ITEM_TOO_LONG),
  assigneeId: z.uuid().nullable(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
})

export const actionItemRef = meetingRef.extend({ itemId: z.uuid() })

export const actionItemArchiveInput = actionItemRef.extend({ archived: z.boolean() })

export type CreateMeetingInput = z.input<typeof createMeetingInput>
export type UpdateMeetingInput = z.input<typeof updateMeetingInput>

// --- Proposals ---------------------------------------------------------------------------------

/** Times checked by checkOptions in the action (1–3, future, ≤ 8 h). */
const optionInput = z.object({ id: z.uuid().nullish(), day, start: time, end: time })

const proposalFields = {
  title: meetingFields.title,
  location: meetingFields.location,
  meetingUrl: meetingFields.meetingUrl,
  agenda: meetingFields.agenda,
  options: z.array(optionInput).max(MAX_OPTIONS, TOO_MANY_OPTIONS),
}

export const createProposalInput = z.object({ projectId: z.uuid(), ...proposalFields })

export const proposalRef = z.object({ projectId: z.uuid(), proposalId: z.uuid() })

export const updateProposalInput = proposalRef.extend(proposalFields)

export const withdrawProposalInput = proposalRef.extend({ withdrawn: z.boolean() })

export const answerInput = proposalRef.extend({
  optionId: z.uuid(),
  answer: z.enum(["free", "busy"]).nullable(),
})

/** Reason checked by checkReason (trim, 1–200, no control characters). */
export const noticeInput = meetingRef.extend({ reason: z.string().max(1000) })

export const noticeWithdrawInput = meetingRef.extend({ withdrawn: z.boolean() })

export type ProposalFormInput = z.input<typeof createProposalInput>

// --- Decisions ---------------------------------------------------------------------------------

export const MAX_DECISION = 300
export const MAX_DECISIONS_PER_MEETING = 50
export const DECISION_REQUIRED = "Write the decision first."
export const DECISION_TOO_LONG = "Keep a decision under 300 characters."
export const TOO_MANY_DECISIONS = "A meeting can have up to 50 decisions."

/** One line: trimmed, inner whitespace and line breaks collapsed, 1–300 characters. */
export const decisionText = z
  .string()
  .max(2_000, DECISION_TOO_LONG)
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1, DECISION_REQUIRED).max(MAX_DECISION, DECISION_TOO_LONG))

export const decisionInput = meetingRef.extend({ text: decisionText })

export const decisionRef = meetingRef.extend({ decisionId: z.uuid() })

export const decisionEditInput = decisionRef.extend({ text: decisionText })

export const decisionArchiveInput = decisionRef.extend({ archived: z.boolean() })

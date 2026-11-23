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

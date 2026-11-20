import { z } from "zod"

const status = z.enum(["todo", "in_progress", "for_review", "done"])
const priority = z.enum(["low", "medium", "high"])
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()

export const titleSchema = z
  .string()
  .trim()
  .min(1, "Give the task a title.")
  .max(120, "Use 120 characters or fewer.")

export const createTaskInput = z.object({
  projectId: z.uuid(),
  title: titleSchema,
  assigneeId: z.uuid().nullable(),
  dueDate: day,
  priority,
  status: status.default("todo"),
})

export const updateTaskInput = z.object({
  taskId: z.uuid(),
  title: titleSchema.optional(),
  description: z.string().max(5000, "Use 5,000 characters or fewer.").nullable().optional(),
  assigneeId: z.uuid().nullable().optional(),
  dueDate: day.optional(),
  priority: priority.optional(),
})

export const moveTaskInput = z.object({ taskId: z.uuid(), status })
export const taskIdInput = z.object({ taskId: z.uuid() })
export const archiveTaskInput = z.object({ taskId: z.uuid(), archived: z.boolean() })

export const checklistAddInput = z.object({
  taskId: z.uuid(),
  text: z.string().trim().min(1).max(200, "Use 200 characters or fewer."),
})
export const checklistToggleInput = z.object({ itemId: z.uuid(), done: z.boolean() })
export const checklistArchiveInput = z.object({ itemId: z.uuid(), archived: z.boolean() })

export const commentInput = z.object({
  taskId: z.uuid(),
  body: z
    .string()
    .trim()
    .min(1, "Write a comment first.")
    .max(2000, "Use 2,000 characters or fewer."),
})

export const linkInput = z.object({
  taskId: z.uuid(),
  url: z.string().max(2000),
  label: z.string().max(80).nullable().optional(),
})
export const linkArchiveInput = z.object({ linkId: z.uuid() })

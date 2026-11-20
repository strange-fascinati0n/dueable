import { z } from "zod"

export const projectFields = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give your project a name.")
    .max(60, "Use 60 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(280, "Use 280 characters or fewer.")
    .optional()
    .transform((v) => (v ? v : null)),
})

export const createProjectInput = projectFields.extend({
  template: z.enum(["thesis", "org_event", "grant", "blank"]),
})

export const updateProjectInput = projectFields.extend({ projectId: z.uuid() })

export const projectIdInput = z.object({ projectId: z.uuid() })

export const memberInput = z.object({ projectId: z.uuid(), userId: z.uuid() })

export const changeRoleInput = memberInput.extend({
  role: z.enum(["leader", "member", "adviser"]),
})

export const inviteEnabledInput = projectIdInput.extend({ enabled: z.boolean() })

export const joinInput = z.object({ code: z.string().max(40) })

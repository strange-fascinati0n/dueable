import { z } from "zod"

/** Optional one-line text: trimmed, inner spaces collapsed, empty → null. */
function optionalLine(max: number) {
  return z
    .string()
    .optional()
    .transform((v) => (v ?? "").replace(/\s+/g, " ").trim())
    .pipe(z.string().max(max, `Use ${max} characters or fewer.`))
    .transform((v) => (v ? v : null))
}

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
  school: optionalLine(80),
  section: optionalLine(40),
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

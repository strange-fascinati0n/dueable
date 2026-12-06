import { z } from "zod"

const bool = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1")

/** Server env shape. Pure (no process.env access) so it can be unit-tested. */
export const serverShape = {
  DATABASE_URL: z.url(),
  DATABASE_URL_UNPOOLED: z.url().optional(),
  DEV_DATABASE_ENDPOINT: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url().optional(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  ADMIN_EMAILS: z.string().min(3),
  DEV_PASSWORD_LOGIN: bool,
  /** Shows "Try the demo" and allows demo sign-in. Off unless "true"/"1". */
  DEMO_ENABLED: bool,
  /** Read-only mode for maintenance or a restore: writes are refused, a banner shows. Off unless "1"/"true". */
  READ_ONLY: bool,
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default("auto"),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  /** Ask Dueable (Cloudflare Workers AI). The assistant is hidden unless both are set. */
  CLOUDFLARE_ACCOUNT_ID: z.string().trim().min(1).optional(),
  CLOUDFLARE_AI_TOKEN: z.string().trim().min(1).optional(),
  VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  VERCEL_URL: z.string().optional(),
  /** Preview only: the branch's stable address (…-git-<branch>-….vercel.app). */
  VERCEL_BRANCH_URL: z.string().optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
}

export type ServerShape = typeof serverShape

export function refineEnv<
  T extends z.ZodType<{ DEV_PASSWORD_LOGIN: boolean; VERCEL_ENV?: string }>,
>(schema: T) {
  return schema.superRefine((env, ctx) => {
    if (
      env.DEV_PASSWORD_LOGIN &&
      (env.VERCEL_ENV === "production" || env.VERCEL_ENV === "preview")
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DEV_PASSWORD_LOGIN"],
        message: "DEV_PASSWORD_LOGIN must not be enabled on Vercel production or preview",
      })
    }
  })
}

export const envSchema = refineEnv(z.object(serverShape))

/** Parse an env record; throws one clear error listing variable names (never values). */
export function parseEnv(raw: Record<string, string | undefined>) {
  const cleaned = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, v === "" ? undefined : v]),
  )
  const result = envSchema.safeParse(cleaned)
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`)
    throw new Error(`Invalid environment variables:\n${lines.join("\n")}`)
  }
  return result.data
}

/** Comma-separated admin list → normalized lowercase emails. */
export function parseAdminEmails(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}

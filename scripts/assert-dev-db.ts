// Guard for scripts that write to the database (migrate, seed, studio).
// Refuses anything except the Neon `dev` branch, and never runs on Vercel.

export type DevDbCheck = { ok: true } | { ok: false; reason: string }

export function checkDevDb(env: Record<string, string | undefined>): DevDbCheck {
  if (env.VERCEL || env.VERCEL_ENV) {
    return {
      ok: false,
      reason: "Refusing to run on Vercel. This script is for the local dev database only.",
    }
  }
  const endpoint = env.DEV_DATABASE_ENDPOINT?.trim()
  if (!endpoint) {
    return {
      ok: false,
      reason:
        "DEV_DATABASE_ENDPOINT is not set. Run `vercel env pull .env.local --environment=development`.",
    }
  }
  const urls = [env.DATABASE_URL, env.DATABASE_URL_UNPOOLED].filter(Boolean) as string[]
  if (urls.length === 0) return { ok: false, reason: "DATABASE_URL is not set." }
  for (const raw of urls) {
    let host: string
    try {
      host = new URL(raw).hostname
    } catch {
      return { ok: false, reason: "DATABASE_URL is not a valid URL." }
    }
    // Neon hosts look like ep-xxxx(-pooler).region.aws.neon.tech
    const ep = host.split(".")[0].replace(/-pooler$/, "")
    if (ep !== endpoint) {
      return { ok: false, reason: "DATABASE_URL does not point at the dev branch. Refusing." }
    }
  }
  return { ok: true }
}

export function assertDevDb(env: Record<string, string | undefined> = process.env): void {
  const result = checkDevDb(env)
  if (!result.ok) {
    console.error(`✖ ${result.reason}`)
    process.exit(1)
  }
}

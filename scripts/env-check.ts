// Prints which env vars are set or missing. Never prints values.
import { loadLocalEnv } from "./load-env"

loadLocalEnv()

const required = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "ADMIN_EMAILS",
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
]
const devOnly = ["DEV_DATABASE_ENDPOINT", "DEV_PASSWORD_LOGIN"]
const optional = ["DEMO_ENABLED", "READ_ONLY", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN"]
const seed = ["SEED_ADMIN_EMAIL", "SEED_STAFF_EMAIL", "SEED_ADVISER_EMAIL", "SEED_NEW_EMAIL"]

let missing = 0
for (const [label, names] of [
  ["required", required],
  ["dev only", devOnly],
  ["optional", optional],
  ["seed (after pnpm db:seed)", seed],
] as const) {
  console.log(`\n${label}`)
  for (const name of names) {
    const set = Boolean(process.env[name]?.trim())
    if (!set && label === "required") missing++
    console.log(`  ${set ? "set    " : "MISSING"}  ${name}`)
  }
}
process.exit(missing ? 1 : 0)

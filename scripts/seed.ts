// Dev-only seed. Refuses any database but the Neon `dev` branch (assertDevDb).
// Creates test users with generated passwords and writes them to .env.local (SEED_*).
// Feature seeds (projects, tasks, submissions) are added in scripts/seed-data.ts.
import { randomBytes, randomUUID } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { assertDevDb } from "./assert-dev-db"
import { loadLocalEnv } from "./load-env"

loadLocalEnv()
assertDevDb()

type SeedUser = {
  key: "ADMIN" | "STAFF" | "MEMBER2" | "ADVISER" | "NEW" | "FORMER"
  name: string
  email: string
  consented: boolean
  /** Profile: nickname, and "upload" (seed photo), "none" (initials) or Google default. */
  nickname?: string
  avatar?: "upload" | "none"
}

export const SEED_USERS: SeedUser[] = [
  { key: "ADMIN", name: "Carlo Mendoza", email: "carlo.mendoza@dueable.test", consented: true },
  {
    key: "STAFF",
    name: "Ana Reyes",
    email: "ana.reyes@dueable.test",
    consented: true,
    nickname: "Ana",
  },
  {
    key: "MEMBER2",
    name: "Benedicto Santiago Villanueva-Dela Cruz III",
    email: "ben.villanueva@dueable.test",
    consented: true,
    nickname: "Benz",
    avatar: "upload",
  },
  {
    key: "ADVISER",
    name: "Prof. Maria Cruz",
    email: "maria.cruz@dueable.test",
    consented: true,
    avatar: "none",
  },
  { key: "NEW", name: "Nina Santos", email: "nina.santos@dueable.test", consented: false },
  // Removed from Thesis Group 3 with past work (Insights "Former members").
  { key: "FORMER", name: "Paolo Garcia", email: "paolo.garcia@dueable.test", consented: true },
]

/** Replace or append SEED_* lines in .env.local without printing anything. */
function writeSeedEnv(values: Record<string, string>) {
  const file = ".env.local"
  const lines = existsSync(file) ? readFileSync(file, "utf8").split(/\r?\n/) : []
  const kept = lines.filter((l) => !Object.keys(values).some((k) => l.startsWith(`${k}=`)))
  while (kept.length && kept[kept.length - 1] === "") kept.pop()
  kept.push("", "# Seed users (dev only, written by pnpm db:seed)")
  for (const [k, v] of Object.entries(values)) kept.push(`${k}="${v}"`)
  writeFileSync(file, kept.join("\n") + "\n")
}

async function main() {
  const { hashPassword } = await import("better-auth/crypto")
  const { db } = await import("../src/server/db")
  const schema = await import("../src/server/db/schema")
  const { eq } = await import("drizzle-orm")
  const { roleForEmail } = await import("../src/server/auth-rules")
  const { seedFeatures } = await import("./seed-data")
  const { putObject } = await import("../src/server/storage")

  // Seeded admin is Carlo regardless of ADMIN_EMAILS (that list holds real Google accounts).
  const env: Record<string, string> = {}
  const ids: Record<SeedUser["key"], string> = {} as never
  const now = new Date()

  for (const u of SEED_USERS) {
    const password = randomBytes(12).toString("base64url")
    const hash = await hashPassword(password)
    const role = u.key === "ADMIN" ? "admin" : roleForEmail(u.email, process.env.ADMIN_EMAILS)
    const [existing] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, u.email))
    let id = existing?.id
    if (id) {
      await db
        .update(schema.user)
        .set({
          name: u.name,
          role,
          banned: false,
          consentedAt: u.consented ? now : null,
          lastProjectId: null,
        })
        .where(eq(schema.user.id, id))
      await db.delete(schema.account).where(eq(schema.account.userId, id))
      await db.delete(schema.session).where(eq(schema.session.userId, id))
    } else {
      const [row] = await db
        .insert(schema.user)
        .values({
          name: u.name,
          email: u.email,
          emailVerified: true,
          role,
          consentedAt: u.consented ? now : null,
        })
        .returning({ id: schema.user.id })
      id = row.id
    }
    // Profile (nickname + photo). The upload is a small committed WebP under avatars/<uuid>.webp.
    let avatarKey: string | null = null
    if (u.avatar === "upload") {
      avatarKey = `avatars/${randomUUID()}.webp`
      await putObject(avatarKey, readFileSync("scripts/assets/benz-avatar.webp"), "image/webp")
    }
    await db
      .update(schema.user)
      .set({ nickname: u.nickname ?? null, avatarKey, avatarSource: u.avatar ?? "google" })
      .where(eq(schema.user.id, id))
    await db
      .insert(schema.account)
      .values({ accountId: id, providerId: "credential", userId: id, password: hash })
    ids[u.key] = id
    env[`SEED_${u.key}_EMAIL`] = u.email
    env[`SEED_${u.key}_PASSWORD`] = password
  }

  await seedFeatures(db, ids)
  // Ben (Member, has an uploaded photo): photo hidden, tasks kept out of the AI, chat mentions muted.
  const ben = { hidePhoto: true, aiOptOut: true, mutedKinds: ["chat_mentions"] }
  await db
    .insert(schema.userPreference)
    .values({ userId: ids.MEMBER2, ...ben })
    .onConflictDoUpdate({ target: schema.userPreference.userId, set: ben })
  writeSeedEnv(env)
  console.log(`✔ Seeded ${SEED_USERS.length} users. Logins are in .env.local (SEED_*).`)
  process.exit(0)
}

main().catch((e) => {
  console.error(
    "✖ Seed failed:",
    e instanceof Error ? e.name : "unknown",
    (e as { code?: string })?.code ?? "",
  )
  process.exit(1)
})

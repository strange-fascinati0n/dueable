import { betterAuth } from "better-auth"
import { isReadOnly } from "@/features/maintenance/service"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin } from "better-auth/plugins/admin"
import { oAuthProxy } from "better-auth/plugins/oauth-proxy"
import { and, eq, gt, sql } from "drizzle-orm"
import { env } from "@/env"
import { parseDevice, shouldAlertNewDevice } from "@/features/account/service"
import { demoPlugin } from "@/features/demo/auth-plugin"
import {
  authBaseUrl,
  branchUrl,
  isReservedEmail,
  productionUrl,
  roleAfterSignIn,
  roleForEmail,
  sessionAllowed,
} from "./auth-rules"
import { db } from "./db"
import * as schema from "./db/schema"

const baseURL = authBaseUrl(env)
const prodURL = productionUrl(env)
const branchURL = branchUrl(env)

/**
 * Remember the device type of each sign-in and ring the bell for a new one. The first time we see
 * a person (first sign-in, or first since this shipped) every device of their current sessions is
 * recorded quietly. Never for the demo. Never blocks sign-in; logs IDs only.
 */
async function recordDevice(s: { userId: string; userAgent?: string | null }) {
  try {
    const [u] = await db
      .select({ isDemo: schema.user.isDemo })
      .from(schema.user)
      .where(eq(schema.user.id, s.userId))
    if (!u || u.isDemo) return
    const device = parseDevice(s.userAgent)
    const known = await db
      .select({ key: schema.knownDevice.deviceKey })
      .from(schema.knownDevice)
      .where(eq(schema.knownDevice.userId, s.userId))
    const knownKeys = known.map((k) => k.key)
    const alert = shouldAlertNewDevice({ isDemo: u.isDemo, knownKeys, key: device.key })

    const devices = new Map([[device.key, device.label]])
    if (knownKeys.length === 0) {
      const others = await db
        .select({ userAgent: schema.session.userAgent })
        .from(schema.session)
        .where(and(eq(schema.session.userId, s.userId), gt(schema.session.expiresAt, new Date())))
      for (const o of others) {
        const d = parseDevice(o.userAgent)
        if (!devices.has(d.key)) devices.set(d.key, d.label)
      }
    }
    const now = new Date()
    await db
      .insert(schema.knownDevice)
      .values([...devices].map(([deviceKey, label]) => ({ userId: s.userId, deviceKey, label })))
      .onConflictDoUpdate({
        target: [schema.knownDevice.userId, schema.knownDevice.deviceKey],
        set: { lastSeenAt: now, label: sql`excluded.label` },
      })
    if (alert) {
      await db.insert(schema.notification).values({
        userId: s.userId,
        projectId: null,
        kind: "new_sign_in",
        payload: { device: device.label },
      })
    }
  } catch (e) {
    console.error("[sign-in] device record failed", s.userId, e instanceof Error ? e.name : "")
  }
}

export const BANNED_MESSAGE = "This account has been turned off. Contact the Dueable team."

export const auth = betterAuth({
  appName: "Dueable",
  baseURL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [baseURL, prodURL, "http://localhost:3000", ...(branchURL ? [branchURL] : [])],
  database: drizzleAdapter(db, { provider: "pg", schema }),
  advanced: {
    database: { generateId: "uuid" },
  },
  user: {
    additionalFields: {
      consentedAt: { type: "date", required: false, input: false },
      lastProjectId: { type: "string", required: false, input: false },
      deletedAt: { type: "date", required: false, input: false },
      isDemo: { type: "boolean", required: false, input: false, defaultValue: false },
      nickname: { type: "string", required: false, input: false },
      avatarKey: { type: "string", required: false, input: false },
      avatarSource: { type: "string", required: false, input: false, defaultValue: "google" },
      lastSeenAt: { type: "date", required: false, input: false },
    },
  },
  emailAndPassword: {
    // Dev-only: seeded test users. Sign-up by password is always off.
    enabled: env.DEV_PASSWORD_LOGIN,
    disableSignUp: true,
  },
  // Google tokens (incl. the optional Calendar grant) are encrypted at rest; Better Auth decrypts
  // them in getAccessToken/refreshToken and still reads older plaintext tokens.
  account: { encryptOAuthTokens: true },
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: "select_account",
      scope: ["openid", "email", "profile"],
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
  },
  databaseHooks: {
    user: {
      create: {
        // Synthetic demo/deleted addresses are never created through sign-in.
        before: async (user) => {
          if (isReservedEmail(user.email)) return false
          return { data: { ...user, role: roleForEmail(user.email, env.ADMIN_EMAILS) } }
        },
      },
    },
    session: {
      create: {
        // Deleted accounts never get a session; the demo account only while DEMO_ENABLED is on.
        before: async (session) => {
          const [u] = await db
            .select({ deletedAt: schema.user.deletedAt, isDemo: schema.user.isDemo })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId))
          if (!u || !sessionAllowed(u, env.DEMO_ENABLED)) return false
        },
        // Re-check ADMIN_EMAILS on every sign-in so admins can be added later via env (promote only).
        after: async (session) => {
          const [u] = await db
            .select({ email: schema.user.email, role: schema.user.role })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId))
          if (!u) return
          const role = roleAfterSignIn(u.role, u.email, env.ADMIN_EMAILS)
          if (u.role !== role) {
            await db.update(schema.user).set({ role }).where(eq(schema.user.id, session.userId))
          }
          await recordDevice(session)
        },
      },
    },
  },
  plugins: [
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
      bannedUserMessage: BANNED_MESSAGE,
    }),
    oAuthProxy({ productionURL: prodURL, currentURL: baseURL }),
    demoPlugin({ enabled: () => env.DEMO_ENABLED, readOnly: () => isReadOnly(env), db: () => db }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session

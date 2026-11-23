import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { admin } from "better-auth/plugins/admin"
import { oAuthProxy } from "better-auth/plugins/oauth-proxy"
import { eq } from "drizzle-orm"
import { env } from "@/env"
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
    demoPlugin({ enabled: () => env.DEMO_ENABLED, db: () => db }),
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session

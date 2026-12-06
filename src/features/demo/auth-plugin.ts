// Better Auth plugin: POST /api/auth/demo/sign-in starts a 2-hour session for the shared demo account.
// Uses Better Auth's own session API (internalAdapter.createSession + setSessionCookie), so the request
// passes its origin check and rate limiter like any sign-in.
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthEndpoint } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import type { Db } from "@/server/db"
import { ensureDemo } from "./reset"
import { DEMO_CLOSED, DEMO_SESSION_MS } from "./service"

export function demoPlugin(opts: {
  enabled: () => boolean
  readOnly: () => boolean
  db: () => Db
}) {
  return {
    id: "dueable-demo",
    endpoints: {
      demoSignIn: createAuthEndpoint("/demo/sign-in", { method: "POST" }, async (ctx) => {
        if (!opts.enabled()) throw new APIError("FORBIDDEN", { message: DEMO_CLOSED })
        const now = new Date()
        const userId = await ensureDemo(opts.db(), now, { readOnly: opts.readOnly() }).catch(() => {
          throw new APIError("FORBIDDEN", { message: DEMO_CLOSED })
        })
        // dontRememberMe: browser-session cookie, and Better Auth never refreshes/extends it.
        const session = await ctx.context.internalAdapter.createSession(userId, true, {
          expiresAt: new Date(now.getTime() + DEMO_SESSION_MS),
        })
        const user = await ctx.context.internalAdapter.findUserById(userId)
        if (!session || !user) throw new APIError("FORBIDDEN", { message: DEMO_CLOSED })
        await setSessionCookie(ctx, { session, user }, true)
        return ctx.json({ ok: true })
      }),
    },
    rateLimit: [{ pathMatcher: (path) => path === "/demo/sign-in", window: 60, max: 10 }],
  } satisfies BetterAuthPlugin
}

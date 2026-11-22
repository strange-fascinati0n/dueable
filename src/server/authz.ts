import { getSessionCookie } from "better-auth/cookies"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { env } from "@/env"
import { type DemoOp, demoRefusal, NOTICES, sessionState } from "@/features/demo/service"
import { ActionError } from "./action"
import { auth } from "./auth"
import { canGlobal } from "./permissions"

export const CONSENT_REQUIRED = "Please accept the Privacy Notice first."

/** Signs out (clears the cookie) and lands on /sign-in, with an optional notice. */
export function sessionEndUrl(reason?: string) {
  return reason ? `/api/session/end?reason=${reason}` : "/api/session/end"
}

/** Current session (one lookup per request). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() })
})

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>["user"]

/** Session that may continue: deleted accounts and closed/expired demo sessions don't. */
async function checkedSession() {
  const session = await getSession()
  if (!session) return { session: null, state: null } as const
  const state = sessionState(session.user, session.session, env.DEMO_ENABLED, new Date())
  return { session, state } as const
}

/** Pages: signed in and consented (unless allowUnconsented for /welcome). */
export async function requireUser(opts: { allowUnconsented?: boolean } = {}): Promise<SessionUser> {
  const { session, state } = await checkedSession()
  if (!session) {
    // A stale cookie would bounce between the proxy and /sign-in: clear it first.
    if (getSessionCookie(await headers())) redirect(sessionEndUrl())
    redirect("/sign-in")
  }
  if (state !== "ok") redirect(sessionEndUrl(state))
  if (!opts.allowUnconsented && !session.user.consentedAt) redirect("/welcome")
  return session.user
}

/** Server actions / route handlers: same checks, returned as friendly errors. */
export async function requireActionUser(
  opts: { allowUnconsented?: boolean } = {},
): Promise<SessionUser> {
  const { session, state } = await checkedSession()
  if (!session) throw new ActionError("Please sign in again.", "/sign-in")
  if (state !== "ok") throw new ActionError(NOTICES[state], sessionEndUrl(state))
  if (!opts.allowUnconsented && !session.user.consentedAt) {
    throw new ActionError(CONSENT_REQUIRED, "/welcome")
  }
  return session.user
}

/** Refuse an app-wide operation for the shared demo account ("That's turned off in the demo."). */
export function assertNotDemo(user: { isDemo?: boolean | null }, op: DemoOp) {
  const refusal = demoRefusal(user, op)
  if (refusal) throw new ActionError(refusal)
}

/** Global admin pages: non-admins get a 404. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser()
  if (!canGlobal(user.role, "admin.users") || user.isDemo) {
    notFound()
  }
  return user
}

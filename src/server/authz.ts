import { getSessionCookie } from "better-auth/cookies"
import { and, eq, isNull, lt, or } from "drizzle-orm"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { env } from "@/env"
import { isFreshSignIn, RECONFIRM_NEEDED } from "@/features/account/service"
import { type DemoOp, demoRefusal, NOTICES, sessionState } from "@/features/demo/service"
import { isReadOnly, READ_ONLY_ERROR } from "@/features/maintenance/service"
import { manilaDay, manilaMidnight, manilaToday } from "@/lib/format"
import { ActionError } from "./action"
import { auth } from "./auth"
import { db } from "./db"
import { user as userTable } from "./db/schema"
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
  const now = new Date()
  const state = sessionState(session.user, session.session, env.DEMO_ENABLED, now)
  if (state === "ok") await touchLastSeen(session.user, now)
  return { session, state } as const
}

/**
 * Record "last active" at most once per Manila day: the session already carries lastSeenAt, so a
 * normal request costs nothing; the first request of the day runs one conditional update.
 */
async function touchLastSeen(
  u: { id: string; isDemo?: boolean | null; lastSeenAt?: Date | null },
  now: Date,
) {
  if (u.isDemo) return
  const today = manilaToday(now)
  if (u.lastSeenAt && manilaDay(new Date(u.lastSeenAt)) === today) return
  try {
    await db
      .update(userTable)
      .set({ lastSeenAt: now })
      .where(
        and(
          eq(userTable.id, u.id),
          or(isNull(userTable.lastSeenAt), lt(userTable.lastSeenAt, manilaMidnight(today))),
        ),
      )
  } catch (e) {
    console.error("[last-seen] failed", e instanceof Error ? e.name : "unknown")
  }
}

/** The current session's id and sign-in time (for the devices list and freshness). */
export async function currentSession() {
  const s = await getSession()
  return s ? { id: s.session.id, createdAt: new Date(s.session.createdAt) } : null
}

/**
 * Delete account, Archive project and Change role need a sign-in from the last 10 minutes.
 * Refused with code "reconfirm" (the client opens Confirm it's you). The demo skips this.
 */
export async function assertFreshSignIn(user: { isDemo?: boolean | null }) {
  if (user.isDemo) return
  const s = await currentSession()
  if (!s || !isFreshSignIn(s.createdAt, new Date())) {
    throw new ActionError(RECONFIRM_NEEDED, undefined, "reconfirm")
  }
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

/** Refuse an app-wide write while Read-only mode is on (sign-in, sign-out and consent stay allowed). */
export function assertWritable() {
  if (isReadOnly(env)) throw new ActionError(READ_ONLY_ERROR)
}

/** Global admin pages: non-admins get a 404. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser()
  if (!canGlobal(user.role, "admin.users") || user.isDemo) {
    notFound()
  }
  return user
}

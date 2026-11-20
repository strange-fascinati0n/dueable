import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { ActionError } from "./action"
import { auth } from "./auth"
import { canGlobal } from "./permissions"

export const CONSENT_REQUIRED = "Please accept the Privacy Notice first."

/** Current session (one lookup per request). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() })
})

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>["user"]

/** Pages: signed in and consented (unless allowUnconsented for /welcome). */
export async function requireUser(opts: { allowUnconsented?: boolean } = {}): Promise<SessionUser> {
  const session = await getSession()
  if (!session) redirect("/sign-in")
  if (!opts.allowUnconsented && !session.user.consentedAt) redirect("/welcome")
  return session.user
}

/** Server actions / route handlers: same checks, returned as friendly errors. */
export async function requireActionUser(
  opts: { allowUnconsented?: boolean } = {},
): Promise<SessionUser> {
  const session = await getSession()
  if (!session) throw new ActionError("Please sign in again.", "/sign-in")
  if (!opts.allowUnconsented && !session.user.consentedAt) {
    throw new ActionError(CONSENT_REQUIRED, "/welcome")
  }
  return session.user
}

/** Global admin pages: non-admins get a 404. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser()
  if (!canGlobal(user.role, "admin.users")) {
    notFound()
  }
  return user
}

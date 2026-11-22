import { headers } from "next/headers"
import { NextResponse, type NextRequest } from "next/server"
import { env } from "@/env"
import { noticeText, sessionState } from "@/features/demo/service"
import { auth } from "@/server/auth"

/**
 * Forced sign-out for sessions that may not continue (deleted account, demo closed or expired) and for
 * stale cookies. A valid, allowed session is left alone (so a link here can't sign out a normal user).
 */
export async function GET(request: NextRequest) {
  const h = await headers()
  const session = await auth.api.getSession({ headers: h })
  if (session) {
    const state = sessionState(session.user, session.session, env.DEMO_ENABLED, new Date())
    if (state === "ok") return NextResponse.redirect(new URL("/", request.url))
  }
  const reason = request.nextUrl.searchParams.get("reason")
  const target = new URL("/sign-in", request.url)
  if (noticeText(reason)) target.searchParams.set("notice", reason!)
  const out = NextResponse.redirect(target)
  try {
    const res = await auth.api.signOut({ headers: h, asResponse: true })
    for (const c of res.headers.getSetCookie()) out.headers.append("set-cookie", c)
  } catch {
    // No session left to end; still expire the cookies below.
  }
  if (!out.headers.has("set-cookie")) {
    for (const name of h.get("cookie")?.match(/[^=;\s]*better-auth\.[^=;\s]+/g) ?? []) {
      out.cookies.set(name, "", { maxAge: 0, path: "/", secure: name.startsWith("__Secure-") })
    }
  }
  return out
}

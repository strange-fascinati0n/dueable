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
  // Same host the browser used (request.url can be normalized to localhost in dev).
  const host = h.get("x-forwarded-host") ?? h.get("host")
  const proto = h.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "")
  const origin = host ? `${proto}://${host}` : request.nextUrl.origin
  const session = await auth.api.getSession({ headers: h })
  if (session) {
    const state = sessionState(session.user, session.session, env.DEMO_ENABLED, new Date())
    if (state === "ok") return NextResponse.redirect(new URL("/", origin))
  }
  const reason = request.nextUrl.searchParams.get("reason")
  const target = new URL("/sign-in", origin)
  if (noticeText(reason)) target.searchParams.set("notice", reason!)
  const out = NextResponse.redirect(target)
  try {
    // Deletes the session row (if any). Its own Set-Cookie headers come without Max-Age, so the
    // cookies are expired explicitly below instead.
    await auth.api.signOut({ headers: h })
  } catch {
    // No session left to end.
  }
  const names = new Set(h.get("cookie")?.match(/(?:__Secure-)?better-auth\.[\w.-]+(?==)/g) ?? [])
  for (const n of ["session_token", "session_data", "dont_remember"]) {
    names.add(`better-auth.${n}`)
    if (proto === "https") names.add(`__Secure-better-auth.${n}`)
  }
  for (const name of names) {
    out.cookies.set(name, "", {
      // Next drops "Max-Age=0" when serializing; a past Expires deletes the cookie everywhere.
      expires: new Date(0),
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: name.startsWith("__Secure-"),
    })
  }
  return out
}

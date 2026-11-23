// Server-only Google Calendar calls via fetch. Tokens come from Better Auth (refreshed there) and
// never leave the server or reach logs. Errors are logged with the meeting id and HTTP status only.
import { auth } from "@/server/auth"
import { googleAccount } from "./queries"
import { eventsUrl, type GoogleEvent } from "./service"

const TIMEOUT_MS = 10_000

function logFailure(op: string, meetingId: string | null, status: number | string) {
  console.error("[google-calendar] failed", op, meetingId ?? "-", status)
}

async function token(userId: string, force = false): Promise<string | null> {
  const acc = await googleAccount(userId)
  if (!acc?.hasRefreshToken) return null
  try {
    const body = { accountId: acc.id, userId }
    const res = force
      ? await auth.api.refreshToken({ body })
      : await auth.api.getAccessToken({ body })
    return res?.accessToken ?? null
  } catch {
    return null
  }
}

type CallResult<T> = { ok: true; data: T } | { ok: false; status: number | string }

/** One Calendar API call; on 401/403 refresh the token once and retry. */
async function call<T>(
  op: string,
  userId: string,
  meetingId: string | null,
  init: { method: string; url: string; body?: unknown },
): Promise<CallResult<T>> {
  for (const force of [false, true]) {
    const access = await token(userId, force)
    if (!access) {
      logFailure(op, meetingId, "no_token")
      return { ok: false, status: "no_token" }
    }
    let res: Response
    try {
      res = await fetch(init.url, {
        method: init.method,
        headers: {
          Authorization: `Bearer ${access}`,
          ...(init.body ? { "Content-Type": "application/json" } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
      })
    } catch {
      logFailure(op, meetingId, "network")
      return { ok: false, status: "network" }
    }
    if ((res.status === 401 || res.status === 403) && !force) continue
    if (!res.ok) {
      logFailure(op, meetingId, res.status)
      return { ok: false, status: res.status }
    }
    const data = res.status === 204 ? (null as T) : ((await res.json().catch(() => null)) as T)
    return { ok: true, data }
  }
  return { ok: false, status: "unauthorized" }
}

export function insertEvent(userId: string, meetingId: string, body: unknown) {
  return call<GoogleEvent>("insert", userId, meetingId, { method: "POST", url: eventsUrl(), body })
}

export function getEvent(userId: string, meetingId: string, eventId: string) {
  return call<GoogleEvent>("get", userId, meetingId, { method: "GET", url: eventsUrl(eventId) })
}

export function patchEvent(userId: string, meetingId: string, eventId: string, body: unknown) {
  return call<GoogleEvent>("patch", userId, meetingId, {
    method: "PATCH",
    url: eventsUrl(eventId),
    body,
  })
}

export async function deleteEvent(userId: string, meetingId: string, eventId: string) {
  const res = await call<null>("delete", userId, meetingId, {
    method: "DELETE",
    url: eventsUrl(eventId),
  })
  // Already gone at Google (410/404) counts as deleted.
  return res.ok || res.status === 404 || res.status === 410
}

/** Best-effort revoke of the whole grant (Disconnect, account deletion). */
export async function revokeGoogle(userId: string): Promise<void> {
  const access = await token(userId)
  if (!access) return
  try {
    const res = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: access }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    })
    if (!res.ok) logFailure("revoke", null, res.status)
  } catch {
    logFailure("revoke", null, "network")
  }
}

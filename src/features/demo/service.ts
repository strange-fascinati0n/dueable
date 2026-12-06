// Pure rules for the shared demo. No database or network here.
import { ACCOUNT_DELETED } from "@/features/account/service"
import { manilaToday } from "@/lib/format"
import type { Action } from "@/server/permissions"

export const DEMO_OFF = "That's turned off in the demo."
export const DEMO_CLOSED = "The demo is closed right now."
export const DEMO_EXPIRED = "The demo session ended. You can start it again anytime."
export const DEMO_UPLOADS_OFF = "File uploads are off in the demo."
export const DEMO_HELPER = "Turned off in the demo"
export const DEMO_EMAIL_HIDDEN = "Hidden in the demo"
export const DEMO_INVITES_OFF = "Invites are off in the demo."

/** Demo sessions last 2 hours from sign-in (never refreshed). */
export const DEMO_SESSION_MS = 2 * 60 * 60 * 1000

/** Project actions the shared demo account can't use (they touch others or break the demo). */
export const DEMO_BLOCKED_ACTIONS: ReadonlySet<Action> = new Set<Action>([
  "project.edit",
  "project.archive",
  "project.leave",
  "member.invite",
  "member.remove",
  "project.export",
])

/** App-wide operations the demo account can't use. */
export type DemoOp =
  | "project.create"
  | "project.join"
  | "upload"
  | "account.delete"
  | "admin"
  | "google.connect"
  | "profile"
  | "account.devices"
  | "account.export"
  | "account.privacy"

/** Is this project action or app operation refused for a demo user? */
export function demoBlocks(op: Action | DemoOp): boolean {
  if (DEMO_BLOCKED_ACTIONS.has(op as Action)) return true
  return (
    op === "project.create" ||
    op === "project.join" ||
    op === "upload" ||
    op === "account.delete" ||
    op === "admin" ||
    op === "google.connect" ||
    op === "profile" ||
    op === "account.devices" ||
    op === "account.export" ||
    op === "account.privacy"
  )
}

/** Refusal message for a user + op, or null when allowed (non-demo users are never refused here). */
export function demoRefusal(user: { isDemo?: boolean | null }, op: Action | DemoOp): string | null {
  return user.isDemo && demoBlocks(op) ? DEMO_OFF : null
}

/** Reset needed when the stored reset day isn't today's Manila day. */
export function needsReset(storedDay: string | null | undefined, now: Date): boolean {
  return storedDay !== manilaToday(now)
}

export type SessionState = "ok" | "deleted" | "demo_closed" | "demo_expired"

/** Whether a session may continue: deleted accounts and closed/expired demo sessions are signed out. */
export function sessionState(
  user: { deletedAt?: Date | null; isDemo?: boolean | null },
  session: { createdAt: Date },
  demoEnabled: boolean,
  now: Date,
): SessionState {
  if (user.deletedAt) return "deleted"
  if (user.isDemo) {
    if (!demoEnabled) return "demo_closed"
    if (now.getTime() - new Date(session.createdAt).getTime() >= DEMO_SESSION_MS) {
      return "demo_expired"
    }
  }
  return "ok"
}

/** Sign-in page notices after a forced sign-out. */
export const NOTICES = {
  demo_closed: DEMO_CLOSED,
  demo_expired: DEMO_EXPIRED,
  deleted: ACCOUNT_DELETED,
} as const
export type Notice = keyof typeof NOTICES

export function noticeText(param: unknown): string | null {
  return typeof param === "string" && param in NOTICES ? NOTICES[param as Notice] : null
}

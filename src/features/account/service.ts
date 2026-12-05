// Pure rules for account deletion. No database or network here.
import { z } from "zod"
import type { MemberRole } from "@/server/db/schema"

export const DELETED_NAME = "Deleted user"
export const DELETE_CONFIRM = "DELETE"
export const SOLE_LEADER_ERROR =
  "You're the only Leader of a project. Make someone else Leader or archive it first."
export const ACCOUNT_DELETED = "Your account was deleted."

/** Server-side check of the typed confirmation (exact, case-sensitive). */
export const deleteInput = z.object({
  confirm: z.literal(DELETE_CONFIRM, { error: "Type DELETE to confirm." }),
})

export function isDeleteConfirmed(text: string): boolean {
  return text === DELETE_CONFIRM
}

/** A deleted person's display name (names are rendered live from `user`, so this shows everywhere). */
export function isDeletedName(name: string | null | undefined): boolean {
  return name === DELETED_NAME
}

export type MembershipRow = {
  projectId: string
  projectName: string
  archived: boolean
  myRole: MemberRole
  activeLeaders: number
  activeMembers: number
}

export type SoleLeaderBlock = {
  projectId: string
  projectName: string
  /** "archive" when they're the only member left (nobody to promote). */
  fix: "members" | "archive"
}

/** Active projects where this person is the only active Leader. Archived projects don't count. */
export function soleLeaderBlocks(rows: MembershipRow[]): SoleLeaderBlock[] {
  return rows
    .filter((r) => !r.archived && r.myRole === "leader" && r.activeLeaders <= 1)
    .map((r) => ({
      projectId: r.projectId,
      projectName: r.projectName,
      fix: r.activeMembers <= 1 ? "archive" : "members",
    }))
}

/** Fields written on deletion: personal data erased, consent kept as a record. */
export function anonymizedUser(userId: string, now: Date) {
  return {
    name: DELETED_NAME,
    email: `deleted-${userId}@deleted.invalid`,
    emailVerified: false,
    image: null,
    nickname: null,
    avatarKey: null,
    avatarSource: "none" as const,
    lastProjectId: null,
    lastSeenAt: null,
    deletedAt: now,
  }
}

// --- Sign-in safety ---------------------------------------------------------------------------

/** Better Auth's default: a session ends after 7 days without use (refreshed at most daily). */
export const SESSION_IDLE_DAYS = 7
/** A sign-in counts as fresh for this long (Delete account, Archive project, Change role). */
export const RECONFIRM_WINDOW_MS = 10 * 60 * 1000
export const RECONFIRM_NEEDED = "Please confirm it's you first."
export const RECONFIRMED_TOAST = "Confirmed. You have 10 minutes to finish."
export const DEMO_DEVICES_TEXT = "Not available in the demo."
export const ONLY_DEVICE_TEXT = "Only this device is signed in."
export const DEVICES_FOOTER = `Dueable signs you out after ${SESSION_IDLE_DAYS} days without use. Not you? Sign out the device, then sign out of Google on it if you can.`

export type DeviceKind = "phone" | "tablet" | "computer"
export type Device = { key: string; label: string; kind: DeviceKind }

/**
 * Browser + OS + phone/tablet/computer from a user agent, e.g. "Safari on iPhone". Small on
 * purpose (no package): unknown browsers → "Unknown browser on <OS>", nothing usable → "Unknown device".
 */
export function parseDevice(userAgent: string | null | undefined): Device {
  const ua = (userAgent ?? "").slice(0, 512)
  let os: { id: string; name: string; kind: DeviceKind } | null = null
  if (/iPad/.test(ua)) os = { id: "ipados", name: "iPad", kind: "tablet" }
  else if (/iPhone|iPod/.test(ua)) os = { id: "ios", name: "iPhone", kind: "phone" }
  else if (/Android/.test(ua))
    os = { id: "android", name: "Android", kind: /Mobile/.test(ua) ? "phone" : "tablet" }
  else if (/Windows/.test(ua)) os = { id: "windows", name: "Windows", kind: "computer" }
  else if (/CrOS/.test(ua)) os = { id: "chromeos", name: "ChromeOS", kind: "computer" }
  else if (/Macintosh|Mac OS X/.test(ua)) os = { id: "mac", name: "Mac", kind: "computer" }
  else if (/Linux/.test(ua)) os = { id: "linux", name: "Linux", kind: "computer" }

  let browser: { id: string; name: string } | null = null
  if (/SamsungBrowser\//.test(ua)) browser = { id: "samsung", name: "Samsung Internet" }
  else if (/Edg(A|iOS)?\//.test(ua)) browser = { id: "edge", name: "Edge" }
  else if (/OPR\/|Opera/.test(ua)) browser = { id: "opera", name: "Opera" }
  else if (/Firefox\/|FxiOS\//.test(ua)) browser = { id: "firefox", name: "Firefox" }
  else if (/CriOS\//.test(ua)) browser = { id: "chrome", name: "Chrome" }
  else if (/Chrome\//.test(ua)) browser = { id: "chrome", name: "Chrome" }
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = { id: "safari", name: "Safari" }

  if (!os) return { key: "unknown", label: "Unknown device", kind: "computer" }
  const key = `${browser?.id ?? "unknown"}|${os.id}|${os.kind}`
  const label = `${browser?.name ?? "Unknown browser"} on ${os.name}`
  return { key, label, kind: os.kind }
}

export function deviceLabel(userAgent: string | null | undefined): string {
  return parseDevice(userAgent).label
}

/** Fresh = signed in less than 10 minutes ago (exactly 10:00 is no longer fresh). */
export function isFreshSignIn(sessionCreatedAt: Date, now: Date): boolean {
  const age = now.getTime() - sessionCreatedAt.getTime()
  return age >= 0 && age < RECONFIRM_WINDOW_MS
}

/**
 * Bell for a new device type? Never for the demo, never when nothing is recorded yet (first
 * sign-in ever, or the first sign-in after this feature shipped), never for a known type.
 */
export function shouldAlertNewDevice(input: {
  isDemo: boolean
  knownKeys: readonly string[]
  key: string
}): boolean {
  if (input.isDemo) return false
  if (input.knownKeys.length === 0) return false
  return !input.knownKeys.includes(input.key)
}

/** Same-origin relative path only ("/p/x/settings?reconfirm=archive"); never "//host" or "/\\". */
export function isSafeReturnPath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return false
  if (/[\r\n\t]/.test(path) || path.includes("\\")) return false
  try {
    const u = new URL(path, "http://x.invalid")
    return u.origin === "http://x.invalid"
  } catch {
    return false
  }
}

export function signedOutOneToast(label: string): string {
  return `Signed out of ${label}.`
}

export function signedOutOthersToast(count: number): string {
  return `Signed out of ${count} other ${count === 1 ? "device" : "devices"}.`
}

export type ReconfirmKind = "delete" | "archive" | "role"

const RECONFIRM_WHY = "This stops someone using your unlocked phone or laptop."

/** The dialog's sentence per action. */
export function reconfirmText(kind: ReconfirmKind, name?: string): string {
  const what =
    kind === "delete"
      ? "delete your account"
      : kind === "archive"
        ? `archive ${name ?? "this project"}`
        : `change ${name ? `${name}'s` : "this person's"} role`
  return `Before you ${what}, pick your Google account again. ${RECONFIRM_WHY}`
}

export type DeviceRowInput = {
  current: boolean
  createdAt: Date
  updatedAt: Date
}

/** Second line of a device row. */
export function deviceSubline(row: DeviceRowInput, formatDate: (d: Date) => string): string {
  if (row.current) return "This device · Active today"
  return `Last active ${formatDate(row.updatedAt)} · Signed in ${formatDate(row.createdAt)}`
}

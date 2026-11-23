import { parseAdminEmails } from "@/env.schema"

export type GlobalRole = "admin" | "user"

/** Global role for an email given the ADMIN_EMAILS list (re-applied on every sign-in). */
export function roleForEmail(email: string, adminEmails: string | undefined): GlobalRole {
  return parseAdminEmails(adminEmails).includes(email.trim().toLowerCase()) ? "admin" : "user"
}

/**
 * Role to store after a sign-in: promote listed emails to admin; never demote automatically
 * (seeded/dev admins and admins granted in the DB keep their role).
 */
export function roleAfterSignIn(
  current: string | null | undefined,
  email: string,
  adminEmails: string | undefined,
): GlobalRole {
  if (current === "admin") return "admin"
  return roleForEmail(email, adminEmails)
}

/**
 * Synthetic addresses (demo personas `@demo.invalid`, deleted accounts `@deleted.invalid`). Google never
 * returns these, so a Google sign-in can never create or attach to such an account; refused anyway.
 */
export function isReservedEmail(email: string): boolean {
  return /\.invalid$/i.test(email.trim())
}

/** May a new session be created for this user? Deleted accounts never; demo only while enabled. */
export function sessionAllowed(
  u: { deletedAt?: Date | null; isDemo?: boolean | null },
  demoEnabled: boolean,
): boolean {
  if (u.deletedAt) return false
  if (u.isDemo && !demoEnabled) return false
  return true
}

/** First ADMIN_EMAILS address: the Privacy Notice contact. */
export function contactEmail(adminEmails: string | undefined): string | undefined {
  return parseAdminEmails(adminEmails)[0]
}

/** Better Auth base URL: explicit BETTER_AUTH_URL, else the Vercel deployment URL, else localhost. */
export function authBaseUrl(e: { BETTER_AUTH_URL?: string; VERCEL_URL?: string }): string {
  if (e.BETTER_AUTH_URL) return e.BETTER_AUTH_URL
  if (e.VERCEL_URL) return `https://${e.VERCEL_URL}`
  return "http://localhost:3000"
}

/** Preview only: the branch's stable address, so sign-in works there too (null elsewhere). */
export function branchUrl(e: { VERCEL_BRANCH_URL?: string; VERCEL_ENV?: string }): string | null {
  return e.VERCEL_ENV === "preview" && e.VERCEL_BRANCH_URL ? `https://${e.VERCEL_BRANCH_URL}` : null
}

export function productionUrl(e: { VERCEL_PROJECT_PRODUCTION_URL?: string }): string {
  return e.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${e.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://dueable.vercel.app"
}

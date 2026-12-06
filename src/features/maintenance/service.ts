// Read-only mode and "can't reach the database" rules. Pure: no database, network or process.env here.
import { type Action, WRITE_ACTIONS } from "@/server/permissions"

export const READ_ONLY_ERROR =
  "Dueable is read-only for a short while. You can look, but changes are paused."
export const READ_ONLY_BANNER =
  "Read-only for maintenance. You can look around; changes are paused."

export const DB_DOWN_TITLE = "Dueable can't reach its database right now."
export const DB_DOWN_BODY = "Your work is saved. Try again in a few minutes."
export const DB_DOWN_ERROR = `${DB_DOWN_TITLE} ${DB_DOWN_BODY}`

/** Is Read-only mode on? (`READ_ONLY` = "1" or "true", parsed to a boolean by the env schema.) */
export function isReadOnly(env: { READ_ONLY?: boolean | null }): boolean {
  return env.READ_ONLY === true
}

/**
 * Refusal for a project action while Read-only is on, or null when allowed. Every write action is refused,
 * and so is Ask Dueable (it saves history and spends the daily AI budget). Reads are never refused.
 */
export function readOnlyRefusal(readOnly: boolean, action: Action): string | null {
  if (!readOnly) return null
  return WRITE_ACTIONS.has(action) || action === "assistant.ask" ? READ_ONLY_ERROR : null
}

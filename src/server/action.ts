import { unstable_rethrow } from "next/navigation"
import { DB_DOWN_ERROR } from "@/features/maintenance/service"
import { dbErrorCode, isDbUnavailable } from "./db-errors"

/** A friendly, user-facing error from a server action. */
export class ActionError extends Error {
  constructor(
    message: string,
    public redirectTo?: string,
    /** Machine-readable reason the client acts on (e.g. "reconfirm" opens Confirm it's you). */
    public code?: ActionCode,
  ) {
    super(message)
    this.name = "ActionError"
  }
}

export type ActionCode = "reconfirm"

export type ActionResult<T = void> =
  { ok: true; data: T } | { ok: false; error: string; redirectTo?: string; code?: ActionCode }

export const GENERIC_ERROR = "Something went wrong. Please try again."

/**
 * Run a server action body and turn known errors into a result. Logs only the error class/code,
 * never messages that could contain personal data.
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    unstable_rethrow(e)
    if (e instanceof ActionError) {
      return {
        ok: false,
        error: e.message,
        redirectTo: e.redirectTo,
        ...(e.code ? { code: e.code } : {}),
      }
    }
    if (isDbUnavailable(e)) {
      console.error("[db] unreachable", dbErrorCode(e))
      return { ok: false, error: DB_DOWN_ERROR }
    }
    const code = (e as { code?: string })?.code
    console.error("[action] failed", e instanceof Error ? e.name : "unknown", code ?? "")
    return { ok: false, error: GENERIC_ERROR }
  }
}

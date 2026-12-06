// Pure: is this error "the database can't be reached" (Neon down, suspended past its limits, timeouts),
// as opposed to an ordinary bug? Walks `.cause` because Drizzle wraps pg errors.

const NETWORK_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
])

/** Postgres SQLSTATEs: connection exceptions (08xxx), shutdown/cannot connect now, too many connections. */
const PG_CODES = new Set(["57P01", "57P02", "57P03", "53300"])

const MESSAGES = [
  "timeout exceeded when trying to connect",
  "connection terminated",
  "connection timeout",
  "connect etimedout",
  "endpoint is disabled",
  "compute time quota",
  "data transfer quota",
  "couldn't connect to compute node",
  "could not connect to compute node",
  "the endpoint has been disabled",
  "client has encountered a connection error",
]

export function isDbUnavailable(err: unknown): boolean {
  let e: unknown = err
  for (let depth = 0; e && depth < 6; depth++) {
    if (typeof e !== "object") return false
    const { code, message, cause } = e as { code?: unknown; message?: unknown; cause?: unknown }
    if (typeof code === "string") {
      if (NETWORK_CODES.has(code) || PG_CODES.has(code) || /^08[0-9A-Z]{3}$/.test(code)) return true
    }
    if (typeof message === "string") {
      const m = message.toLowerCase()
      if (MESSAGES.some((s) => m.includes(s))) return true
    }
    e = cause
  }
  return false
}

/** Short, data-free label for logs (error code only). */
export function dbErrorCode(err: unknown): string {
  let e: unknown = err
  for (let depth = 0; e && typeof e === "object" && depth < 6; depth++) {
    const code = (e as { code?: unknown }).code
    if (typeof code === "string") return code
    e = (e as { cause?: unknown }).cause
  }
  return "timeout"
}

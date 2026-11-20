import { env } from "@/env"
import { authBaseUrl } from "./auth-rules"

/** Absolute app origin for links people share (invite links). */
export function appUrl(path = ""): string {
  return `${authBaseUrl(env)}${path}`
}

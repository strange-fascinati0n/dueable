"use client"

import { useEffect, useState } from "react"

/**
 * After an error page appears: is the database the cause? Production hides server error details from the
 * browser, so ask /api/health (which still reports `db`). null = checking or unknown.
 */
export function useDbDown(): boolean | null {
  const [down, setDown] = useState<boolean | null>(null)
  useEffect(() => {
    const ctrl = new AbortController()
    // Longer than the server's 8 s connect timeout, so a slow wake-up still gets an answer.
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    fetch("/api/health", { cache: "no-store", signal: ctrl.signal })
      .then((r) => r.json() as Promise<{ db?: boolean }>)
      .then((h) => setDown(h.db === false))
      .catch(() => setDown(null))
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [])
  return down
}

"use client"

import { useRouter } from "next/navigation"
import { useCallback, useTransition } from "react"
import { toast } from "sonner"

type Result<T> =
  { ok: true; data: T } | { ok: false; error: string; redirectTo?: string; code?: "reconfirm" }

/**
 * Run a server action from the client: toast friendly errors, follow redirectTo
 * (e.g. removed member → /projects), refresh server data on success.
 */
export function useAction() {
  const router = useRouter()
  const [pending, start] = useTransition()

  const run = useCallback(
    <T>(
      fn: () => Promise<Result<T>>,
      opts: {
        success?: string
        onSuccess?: (data: T) => void
        refresh?: boolean
        /** The sign-in is too old for this action: open Confirm it's you (no error toast). */
        onReconfirm?: () => void
      } = {},
    ) =>
      new Promise<Result<T>>((resolve) => {
        start(async () => {
          const res = await fn()
          if (!res.ok && res.code === "reconfirm" && opts.onReconfirm) {
            opts.onReconfirm()
          } else if (!res.ok) {
            toast.error(res.error)
            // Route handlers (forced sign-out) need a full navigation, not a client transition.
            if (res.redirectTo?.startsWith("/api/")) window.location.assign(res.redirectTo)
            else if (res.redirectTo) router.push(res.redirectTo)
          } else {
            if (opts.success) toast.success(opts.success)
            opts.onSuccess?.(res.data)
            if (opts.refresh !== false) router.refresh()
          }
          resolve(res)
        })
      }),
    [router],
  )

  return { run, pending }
}

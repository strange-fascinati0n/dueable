"use client"

import { Loader2, ShieldCheck } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { devReconfirm } from "@/features/auth/actions"
import { GoogleMark } from "@/features/auth/components/sign-in-buttons"
import { authClient } from "@/lib/auth-client"
import { beginReconfirm, finishReconfirm } from "../actions"
import { isSafeReturnPath, RECONFIRMED_TOAST, type ReconfirmKind } from "../service"

const FAILED = "Sign-in didn't start. Please try again."

/**
 * "Confirm it's you": the person picks their Google account again (locally, the dev password form
 * too). The page comes back to `returnTo`, whose `?reconfirm=` tells it what to reopen, since iPhone
 * Safari returns through a full-page load.
 */
export function ConfirmItsYouDialog({
  open,
  onOpenChange,
  text,
  returnTo,
  devLogin = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  text: string
  returnTo: string
  devLogin?: boolean
}) {
  const [pending, setPending] = useState(false)
  const back = returnTo.split("?")[0]

  async function onGoogle() {
    if (!isSafeReturnPath(returnTo)) return
    setPending(true)
    const res = await beginReconfirm()
    if (!res.ok) {
      toast.error(res.error)
      setPending(false)
      return
    }
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: returnTo,
      errorCallbackURL: back,
    })
    if (error) {
      toast.error(FAILED)
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />
            Confirm it&apos;s you
          </DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onGoogle} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <GoogleMark />}
            Continue with Google
          </Button>
        </DialogFooter>
        {devLogin ? <DevReconfirm returnTo={returnTo} /> : null}
      </DialogContent>
    </Dialog>
  )
}

/** Local development only: seeded test users sign in again without Google. */
function DevReconfirm({ returnTo }: { returnTo: string }) {
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <p className="text-xs text-muted-foreground">Local development only</p>
      <Button
        variant="ghost"
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const begun = await beginReconfirm()
            if (!begun.ok) return void toast.error(begun.error)
            const res = await devReconfirm(returnTo)
            if (res && !res.ok) toast.error(res.error)
          })
        }
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Sign in again as this seeded user
      </Button>
    </div>
  )
}

/**
 * Back from Confirm it's you: when `?reconfirm=<kind>` is in the URL, remove the replaced session,
 * drop the reconfirm params from the URL, toast, and hand the params to the page to reopen its step.
 */
export function useReconfirmReturn(
  kind: ReconfirmKind,
  onReady: (params: URLSearchParams) => void,
) {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const handled = useRef(false)
  const ready = useRef(onReady)
  useEffect(() => {
    ready.current = onReady
  })

  useEffect(() => {
    if (handled.current || params.get("reconfirm") !== kind) return
    handled.current = true
    const snapshot = new URLSearchParams(params.toString())
    const rest = new URLSearchParams(params.toString())
    for (const k of ["reconfirm", "user", "role"]) rest.delete(k)
    const qs = rest.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    void finishReconfirm().then((res) => {
      if (res.ok && res.data.fresh) {
        toast.success(RECONFIRMED_TOAST)
        ready.current(snapshot)
      }
    })
  }, [kind, params, pathname, router])
}

/** `/path?reconfirm=<kind>&…` for the dialog's return. */
export function reconfirmReturnPath(
  pathname: string,
  kind: ReconfirmKind,
  extra: Record<string, string> = {},
): string {
  const q = new URLSearchParams({ reconfirm: kind, ...extra })
  return `${pathname}?${q.toString()}`
}

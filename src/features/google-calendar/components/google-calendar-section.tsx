"use client"

import { CalendarPlus, Loader2, Unplug } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DEMO_HELPER } from "@/features/demo/service"
import { authClient } from "@/lib/auth-client"
import { disconnectGoogleCalendar } from "../actions"
import {
  CALENDAR_SCOPE,
  CONNECT_TEXT,
  CONNECTED_TOAST,
  DISCONNECT_CONFIRM_TEXT,
  DISCONNECT_CONFIRM_TITLE,
  DISCONNECTED_TOAST,
  NOT_CONNECTED_TOAST,
} from "../service"

export type GoogleSectionState = "connected" | "notConnected" | "demo"

/** Account → Google Calendar: Connect (incremental scope, offline) / Disconnect. */
export function GoogleCalendarSection({
  state,
  email,
}: {
  state: GoogleSectionState
  email: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const { run, pending } = useAction()
  const [connecting, setConnecting] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const shown = useRef(false)

  // Back from Google: one toast, then drop the query param.
  const result = params.get("google")
  useEffect(() => {
    if (!result || shown.current) return
    shown.current = true
    if (result === "connected" && state === "connected") toast.success(CONNECTED_TOAST)
    else toast.error(NOT_CONNECTED_TOAST)
    router.replace(`${pathname}#google`, { scroll: false })
  }, [result, state, router, pathname])

  async function connect() {
    setConnecting(true)
    const res = await authClient.linkSocial({
      provider: "google",
      scopes: [CALENDAR_SCOPE],
      // Offline access (refresh token) only for this request; normal sign-in is unchanged.
      additionalParams: { access_type: "offline", prompt: "consent" },
      callbackURL: "/account?google=connected",
      errorCallbackURL: "/account?google=failed",
    })
    if (res?.error) {
      setConnecting(false)
      toast.error(NOT_CONNECTED_TOAST)
    }
  }

  return (
    <Card id="google" className="flex scroll-mt-20 flex-col gap-3 p-4 shadow-card">
      <h2 className="text-lead font-semibold">Google Calendar</h2>
      {state === "connected" ? (
        <>
          <p className="text-sm break-words text-muted-foreground">
            Connected as <span className="font-medium text-foreground">{email}</span>
          </p>
          <Button
            variant="outline"
            className="self-start"
            disabled={pending}
            onClick={() => setConfirm(true)}
          >
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Unplug aria-hidden />}
            Disconnect
          </Button>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={DISCONNECT_CONFIRM_TITLE}
            description={DISCONNECT_CONFIRM_TEXT}
            confirmLabel="Disconnect"
            destructive
            onConfirm={() => run(() => disconnectGoogleCalendar(), { success: DISCONNECTED_TOAST })}
          />
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{CONNECT_TEXT}</p>
          <Button
            className="self-start"
            disabled={state === "demo" || connecting}
            title={state === "demo" ? DEMO_HELPER : undefined}
            onClick={connect}
          >
            {connecting ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <CalendarPlus aria-hidden />
            )}
            Connect Google Calendar
          </Button>
          {state === "demo" ? <p className="text-xs text-muted-foreground">{DEMO_HELPER}</p> : null}
        </>
      )}
    </Card>
  )
}

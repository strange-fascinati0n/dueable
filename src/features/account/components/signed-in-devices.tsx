"use client"

import { Loader2, LogOut, Monitor, Smartphone, Tablet } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useAction } from "@/components/use-action"
import { revokeMySession, revokeOtherSessions } from "../actions"
import { type DeviceKind, ONLY_DEVICE_TEXT } from "../service"

export type DeviceRow = {
  id: string
  label: string
  kind: DeviceKind
  subline: string
  current: boolean
}

const ICON = { phone: Smartphone, tablet: Tablet, computer: Monitor } as const

/** One row per signed-in session. This device has no button: the profile menu signs it out. */
export function SignedInDevices({ rows }: { rows: DeviceRow[] }) {
  const { run, pending } = useAction()
  const [busy, setBusy] = useState<string | null>(null)
  const others = rows.filter((r) => !r.current)

  function signOut(id: string) {
    setBusy(id)
    void run(() => revokeMySession({ sessionId: id }), {
      onSuccess: (msg) => toast.success(msg),
    }).finally(() => setBusy(null))
  }

  function signOutOthers() {
    setBusy("others")
    void run(() => revokeOtherSessions(), {
      onSuccess: (msg) => toast.success(msg),
    }).finally(() => setBusy(null))
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y rounded-md border">
        {rows.map((r) => {
          const Icon = ICON[r.kind]
          return (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex min-w-0 flex-1 basis-48 flex-col">
                <span className="font-medium break-words">{r.label}</span>
                <span className="text-xs break-words text-muted-foreground">{r.subline}</span>
              </span>
              {r.current ? null : (
                <Button
                  variant="outline"
                  className="min-h-11 max-sm:ml-8"
                  disabled={pending}
                  onClick={() => signOut(r.id)}
                  aria-label={`Sign out ${r.label}`}
                >
                  {busy === r.id ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <LogOut className="size-4" aria-hidden />
                  )}
                  Sign out
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {others.length ? (
        <Button
          variant="outline"
          className="min-h-11 self-start"
          disabled={pending}
          onClick={signOutOthers}
        >
          {busy === "others" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Sign out everywhere else
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">{ONLY_DEVICE_TEXT}</p>
      )}
    </div>
  )
}

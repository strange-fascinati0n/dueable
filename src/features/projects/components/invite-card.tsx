"use client"

import { RotateCcw } from "lucide-react"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { ShareLinkButton } from "@/components/share-link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useAction } from "@/components/use-action"
import { resetInviteCode, setInviteEnabled } from "../actions"
import { formatInviteCode } from "../service"

export function InviteCard({
  projectId,
  projectName,
  inviteCode,
  enabled,
  origin,
  readOnly,
}: {
  projectId: string
  projectName: string
  inviteCode: string
  enabled: boolean
  origin: string
  readOnly: boolean
}) {
  const { run, pending } = useAction()
  const [confirmReset, setConfirmReset] = useState(false)
  const url = `${origin}/join/${inviteCode}`

  return (
    <Card className="flex flex-col gap-4 p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lead font-semibold">Invite people</h2>
        <div className="flex items-center gap-2">
          <Switch
            id="invite-enabled"
            checked={enabled}
            disabled={pending || readOnly}
            onCheckedChange={(v) => run(() => setInviteEnabled({ projectId, enabled: v }))}
          />
          <Label htmlFor="invite-enabled" className="font-normal">
            Allow joining by link
          </Label>
        </div>
      </div>
      {enabled ? (
        <>
          <ShareLinkButton url={url} title={`Join ${projectName} on Dueable`} />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Invite code</span>
              <span className="tabular text-lead font-semibold tracking-widest">
                {formatInviteCode(inviteCode)}
              </span>
            </div>
            <Button
              variant="ghost"
              disabled={pending || readOnly}
              onClick={() => setConfirmReset(true)}
            >
              <RotateCcw className="size-4" aria-hidden /> Reset link
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Anyone with this link can join as a Member. You can change roles later.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Joining by link is turned off.</p>
      )}
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset invite link?"
        description="The old link and code will stop working."
        confirmLabel="Reset"
        onConfirm={() =>
          run(() => resetInviteCode({ projectId }), { success: "Invite link reset" })
        }
      />
    </Card>
  )
}

"use client"

import { Loader2, UserX } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { sendAbsenceNotice, setNoticeWithdrawn } from "../proposal-actions"
import {
  checkReason,
  MAX_REASON,
  NOTICE_DIALOG_TITLE,
  NOTICE_REASON_LABEL,
  NOTICE_SENT,
  NOTICE_WITHDRAWN,
  noticeCardText,
} from "../proposals"

/**
 * "I can't attend" for Leaders/Members: a button before the start, then a card with Change and
 * Withdraw; read-only from the start on (`editable` false). Only Leaders see the reason elsewhere.
 */
export function CantAttend({
  projectId,
  meetingId,
  reason,
  editable,
}: {
  projectId: string
  meetingId: string
  /** The viewer's active notice, or null. */
  reason: string | null
  editable: boolean
}) {
  const { run, pending } = useAction()
  const [open, setOpen] = useState(false)

  function withdraw() {
    run(() => setNoticeWithdrawn({ projectId, meetingId, withdrawn: true }), {
      onSuccess: () =>
        toast(NOTICE_WITHDRAWN, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () =>
              run(() => setNoticeWithdrawn({ projectId, meetingId, withdrawn: false })),
          },
        }),
    })
  }

  const dialog = editable ? (
    <NoticeDialog
      key={reason ?? ""}
      open={open}
      onOpenChange={setOpen}
      projectId={projectId}
      meetingId={meetingId}
      initial={reason ?? ""}
    />
  ) : null

  if (!reason) {
    if (!editable) return null
    return (
      <>
        <Button
          variant="outline"
          className="min-h-11 w-full sm:w-auto"
          onClick={() => setOpen(true)}
        >
          <UserX aria-hidden /> I can&apos;t attend
        </Button>
        {dialog}
      </>
    )
  }

  return (
    <div
      role="status"
      className="flex w-full basis-full flex-col gap-3 rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 text-sm sm:flex-row sm:items-center"
    >
      <span className="flex min-w-0 flex-1 items-start gap-2">
        <UserX className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        <span className="min-w-0 break-words">{noticeCardText(reason)}</span>
      </span>
      {editable ? (
        <span className="flex shrink-0 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="min-h-11 md:min-h-8"
            onClick={() => setOpen(true)}
          >
            Change
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 md:min-h-8"
            disabled={pending}
            onClick={withdraw}
          >
            Withdraw
          </Button>
        </span>
      ) : null}
      {dialog}
    </div>
  )
}

function NoticeDialog({
  open,
  onOpenChange,
  projectId,
  meetingId,
  initial,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  meetingId: string
  initial: string
}) {
  const id = useId()
  const { run, pending } = useAction()
  const [text, setText] = useState(initial)
  const [error, setError] = useState<string | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const r = checkReason(text)
    if (!r.ok) {
      setError(r.error)
      return
    }
    setError(null)
    run(() => sendAbsenceNotice({ projectId, meetingId, reason: r.reason }), {
      success: NOTICE_SENT,
      onSuccess: () => onOpenChange(false),
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{NOTICE_DIALOG_TITLE}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-reason`}>{NOTICE_REASON_LABEL}</Label>
            <Textarea
              id={`${id}-reason`}
              value={text}
              maxLength={MAX_REASON}
              rows={3}
              placeholder="e.g. Family emergency"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${id}-err` : undefined}
              onChange={(e) => setText(e.target.value)}
            />
            <span className="tabular self-end text-xs text-muted-foreground">
              {text.length}/{MAX_REASON}
            </span>
            {error ? (
              <p id={`${id}-err`} className="text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Send
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

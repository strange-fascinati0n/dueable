"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useAction } from "@/components/use-action"
import { useIsMobile } from "@/hooks/use-mobile"
import { startRound } from "../actions"

const HEADING = "Start peer evaluation"

function Form({
  projectId,
  defaultTitle,
  onDone,
}: {
  projectId: string
  defaultTitle: string
  onDone: () => void
}) {
  const [title, setTitle] = useState(defaultTitle)
  const [error, setError] = useState<string | null>(null)
  const { run, pending } = useAction()
  return (
    <form
      className="flex flex-col gap-4 px-4 pb-4 sm:px-0 sm:pb-0"
      onSubmit={async (e) => {
        e.preventDefault()
        const t = title.trim()
        if (!t) return setError("Add a title.")
        if (t.length > 80) return setError("Keep the title under 80 characters.")
        setError(null)
        const res = await run(() => startRound({ projectId, title: t }))
        if (res.ok) onDone()
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="round-title">Title</Label>
        <Input
          id="round-title"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "round-title-error" : undefined}
          autoFocus
        />
        {error ? (
          <p id="round-title-error" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={pending} className="self-end">
        Start
      </Button>
    </form>
  )
}

/** Dialog on desktop, bottom sheet on phones. */
export function StartRoundDialog({
  projectId,
  open,
  onOpenChange,
  defaultTitle,
}: {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultTitle: string
}) {
  const mobile = useIsMobile()
  const form = (
    <Form projectId={projectId} defaultTitle={defaultTitle} onDone={() => onOpenChange(false)} />
  )
  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="pb-safe max-h-[90dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{HEADING}</SheetTitle>
          </SheetHeader>
          {form}
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{HEADING}</DialogTitle>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  )
}

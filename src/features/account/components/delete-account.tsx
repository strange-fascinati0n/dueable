"use client"

import { Loader2, Trash2 } from "lucide-react"
import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { checkFreshSignIn, deleteMyAccount } from "../actions"
import { isDeleteConfirmed, reconfirmText } from "../service"
import { ConfirmItsYouDialog, reconfirmReturnPath, useReconfirmReturn } from "./confirm-its-you"

const RETURN_TO = reconfirmReturnPath("/account", "delete")

export function DeleteAccountButton({ devLogin = false }: { devLogin?: boolean }) {
  const [open, setOpen] = useState(false)
  const [reconfirm, setReconfirm] = useState(false)
  const [checking, startCheck] = useTransition()
  // Back from Confirm it's you: straight to the DELETE box (typed once).
  useReconfirmReturn("delete", () => setOpen(true))

  /** Confirm it's you first when the sign-in is older than 10 minutes, then the DELETE box. */
  function onStart() {
    startCheck(async () => {
      const res = await checkFreshSignIn()
      if (!res.ok) toast.error(res.error)
      else if (res.data.fresh) setOpen(true)
      else setReconfirm(true)
    })
  }
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const ready = isDeleteConfirmed(text)

  function onOpenChange(o: boolean) {
    if (pending) return
    setOpen(o)
    if (!o) {
      setText("")
      setError(null)
    }
  }

  function onConfirm(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) return
    setError(null)
    start(async () => {
      const res = await deleteMyAccount({ confirm: text })
      if (res.ok) {
        // Clears the session cookie and lands on /sign-in with "Your account was deleted."
        window.location.assign(new URL("/api/session/end?reason=deleted", window.location.origin))
        return
      }
      if (res.code === "reconfirm") {
        setOpen(false)
        setText("")
        setReconfirm(true)
        return
      }
      setError(res.error)
    })
  }

  return (
    <>
      <Button variant="destructive" className="self-start" onClick={onStart} disabled={checking}>
        {checking ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Trash2 className="size-4" aria-hidden />
        )}
        Delete my account
      </Button>
      <ConfirmItsYouDialog
        open={reconfirm}
        onOpenChange={setReconfirm}
        text={reconfirmText("delete")}
        returnTo={RETURN_TO}
        devLogin={devLogin}
      />
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <form onSubmit={onConfirm} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>
                Your name, email, photo and Google sign-in are erased. Your tasks, comments and
                submissions stay in your groups as “Deleted user”. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
              <Input
                id="delete-confirm"
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={pending}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={pending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="destructive" disabled={!ready || pending}>
                {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                Delete account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

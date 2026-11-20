"use client"

import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { joinProject } from "../actions"

/** "Join with code" dialog, opened from the switcher, /projects or the command bar. */
export function JoinCodeDialog() {
  const { joinOpen, setJoinOpen } = useShell()
  const router = useRouter()
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    start(async () => {
      const res = await joinProject({ code })
      if (!res.ok) {
        setError(res.error)
        return
      }
      setJoinOpen(false)
      setCode("")
      router.push(`/p/${res.data.projectId}`)
    })
  }

  return (
    <Dialog
      open={joinOpen}
      onOpenChange={(o) => {
        setJoinOpen(o)
        if (!o) setError(null)
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Join with code</DialogTitle>
            <DialogDescription>Ask your project leader for the invite code.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="join-code">Enter invite code</Label>
            <Input
              id="join-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="K7P4-QX2M"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="tabular uppercase"
              maxLength={20}
              required
            />
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending || !code.trim()}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Join
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

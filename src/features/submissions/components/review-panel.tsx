"use client"

import { Check, Loader2, RotateCcw } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { reviewSubmission } from "../actions"

export function ReviewPanel({
  submissionId,
  versionId,
  versionNumber,
}: {
  submissionId: string
  versionId: string
  versionNumber: number
}) {
  const router = useRouter()
  const [decision, setDecision] = useState<"approved" | "needs_revision" | null>(null)
  const [comment, setComment] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  function send() {
    if (!decision) return
    setError(null)
    start(async () => {
      const res = await reviewSubmission({ submissionId, versionId, decision, comment })
      if (!res.ok) {
        setError(res.error)
        if (res.error.startsWith("A newer version")) router.refresh()
        return
      }
      toast.success(decision === "approved" ? "Approved" : "Sent back for revision")
      setDecision(null)
      setComment("")
      router.refresh()
    })
  }

  const decisionButtons = (
    <div className="grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant="outline"
        aria-pressed={decision === "approved"}
        className={cn(decision === "approved" && "border-success bg-success/12 text-success")}
        onClick={() => setDecision("approved")}
      >
        <Check className="size-4" aria-hidden /> Approve
      </Button>
      <Button
        type="button"
        variant="outline"
        aria-pressed={decision === "needs_revision"}
        className={cn(decision === "needs_revision" && "border-warning bg-warning/12 text-warning")}
        onClick={() => setDecision("needs_revision")}
      >
        <RotateCcw className="size-4" aria-hidden /> Needs revision
      </Button>
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Review v{versionNumber}</h3>
      <div className="hidden md:block">{decisionButtons}</div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="review-comment">Feedback (required for Needs revision)</Label>
        <Textarea
          id="review-comment"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={2000}
          rows={3}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button onClick={send} disabled={!decision || pending} className="hidden md:inline-flex">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Send review
      </Button>
      {/* Phone: sticky bottom bar */}
      <div className="pb-safe fixed inset-x-0 bottom-14 z-20 flex flex-col gap-2 border-t bg-background/95 p-3 backdrop-blur md:hidden">
        {decisionButtons}
        {decision ? (
          <Button onClick={send} disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Send review
          </Button>
        ) : null}
      </div>
    </div>
  )
}

"use client"

import { CircleCheck, CircleX } from "lucide-react"
import { useState } from "react"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { answerOption } from "../proposal-actions"
import type { ProposalAnswer } from "../proposals"

/** Free / Busy for one option: saves at once (optimistic); tapping the pressed one clears it. */
export function AnswerButtons({
  projectId,
  proposalId,
  optionId,
  value,
  label,
  disabled,
}: {
  projectId: string
  proposalId: string
  optionId: string
  value: ProposalAnswer | null
  /** Option time, for screen readers ("Thu, Dec 10 · 3:00 – 4:00 PM"). */
  label: string
  disabled?: boolean
}) {
  const { run } = useAction()
  const [shown, setShown] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  // Server data changed (refresh after save): follow it.
  if (value !== prevValue) {
    setPrevValue(value)
    setShown(value)
  }

  function pick(a: ProposalAnswer) {
    const next = shown === a ? null : a
    const before = shown
    setShown(next)
    run(() => answerOption({ projectId, proposalId, optionId, answer: next })).then((r) => {
      if (!r.ok) setShown(before)
    })
  }

  const btn = (a: ProposalAnswer, text: string, Icon: typeof CircleCheck) => {
    const on = shown === a
    return (
      <Button
        type="button"
        variant="outline"
        aria-pressed={on}
        disabled={disabled}
        onClick={() => pick(a)}
        className={cn(
          "min-h-11 flex-1 sm:flex-none",
          // Pressed: tinted fill + coloured border in both themes (dark: overrides the outline's own fill).
          on &&
            (a === "free"
              ? "border-success bg-success/15 text-success hover:bg-success/20 hover:text-success dark:border-success dark:bg-success/20 dark:hover:bg-success/25"
              : "border-danger bg-danger/15 text-danger hover:bg-danger/20 hover:text-danger dark:border-danger dark:bg-danger/20 dark:hover:bg-danger/25"),
        )}
      >
        <Icon aria-hidden /> {text}
      </Button>
    )
  }

  return (
    <div role="group" aria-label={`Your answer for ${label}`} className="flex gap-2">
      {btn("free", "Free", CircleCheck)}
      {btn("busy", "Busy", CircleX)}
    </div>
  )
}

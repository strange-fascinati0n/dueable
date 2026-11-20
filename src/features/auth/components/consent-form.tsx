"use client"

import { Loader2 } from "lucide-react"
import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { acceptConsent } from "../actions"

export function ConsentForm() {
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await acceptConsent({ agreed: checked })
          if (res && !res.ok) setError(res.error)
        })
      }}
    >
      <div className="flex items-start gap-3">
        <Checkbox
          id="consent"
          checked={checked}
          onCheckedChange={(v) => setChecked(v === true)}
          className="mt-0.5 pointer-coarse:size-5"
        />
        <Label htmlFor="consent" className="leading-normal font-normal">
          I have read the Privacy Notice. If I am under 18, my parent or guardian knows I use
          Dueable.
        </Label>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={!checked || pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Continue
      </Button>
    </form>
  )
}

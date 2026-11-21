"use client"

import { useState } from "react"
import { RolePill } from "@/components/role-pill"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/use-action"
import { cn } from "@/lib/utils"
import type { MemberRole } from "@/server/db/schema"
import { saveRatings } from "../actions"
import {
  cardError,
  COMMENT_HINT,
  MAX_COMMENT,
  ratedHeader,
  SCORE_ERROR,
  SCORE_LABEL,
} from "../service"

export type Teammate = {
  userId: string
  name: string
  role: MemberRole
  numbers: {
    done: number
    onTime: string
    onTimeTitle: string
    open: number
    subs: string
    subsTitle: string
  }
  score: number | null
  comment: string
}

type CardState = { score: number | null; comment: string }

function Num({ label, value, title }: { label: string; value: React.ReactNode; title?: string }) {
  return (
    <div className="flex flex-col" title={title}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular font-medium">{value}</dd>
    </div>
  )
}

export function RateForm({
  roundId,
  roundTitle,
  teammates,
}: {
  roundId: string
  roundTitle: string
  teammates: Teammate[]
}) {
  const [cards, setCards] = useState<Record<string, CardState>>(() =>
    Object.fromEntries(teammates.map((t) => [t.userId, { score: t.score, comment: t.comment }])),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { run, pending } = useAction()
  const savedCount = teammates.filter((t) => t.score !== null).length

  const update = (id: string, patch: Partial<CardState>) => {
    setCards((c) => ({ ...c, [id]: { ...c[id], ...patch } }))
    if (errors[id]) setErrors((e) => ({ ...e, [id]: "" }))
  }

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const next: Record<string, string> = {}
    for (const t of teammates) {
      const err = cardError(cards[t.userId])
      if (err) next[t.userId] = err
    }
    setErrors(next)
    const firstBad = teammates.find((t) => next[t.userId])
    if (firstBad) {
      document.getElementById(`card-${firstBad.userId}`)?.scrollIntoView({ block: "center" })
      return
    }
    const ratings = teammates
      .filter((t) => cards[t.userId].score !== null)
      .map((t) => ({
        rateeId: t.userId,
        score: cards[t.userId].score as number,
        comment: cards[t.userId].comment.trim() || null,
      }))
    if (!ratings.length) {
      setErrors({ [teammates[0].userId]: SCORE_ERROR })
      return
    }
    await run(() => saveRatings({ roundId, ratings }), { success: "Ratings saved" })
  }

  return (
    <form onSubmit={onSave} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1">
        <h1 className="text-display">Rate your teammates</h1>
        <p className="break-words text-muted-foreground">{roundTitle}</p>
        <p className="tabular text-sm font-medium">
          {ratedHeader({ done: savedCount, total: teammates.length })}
        </p>
      </div>

      {teammates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No teammates to rate.</p>
      ) : null}

      {teammates.map((t) => {
        const state = cards[t.userId]
        const err = errors[t.userId]
        const commentId = `comment-${t.userId}`
        return (
          <Card
            key={t.userId}
            id={`card-${t.userId}`}
            className={cn(
              "flex scroll-mt-20 flex-col gap-4 p-4 shadow-card",
              err && "border-danger",
            )}
          >
            <div className="flex min-w-0 items-start justify-between gap-2">
              <h2 className="min-w-0 text-lead font-semibold break-words">{t.name}</h2>
              <RolePill role={t.role} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
              <Num label="Done" value={t.numbers.done} />
              <Num label="On time" value={t.numbers.onTime} title={t.numbers.onTimeTitle} />
              <Num label="Open" value={t.numbers.open} />
              <Num label="Submissions on time" value={t.numbers.subs} title={t.numbers.subsTitle} />
            </dl>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Score</legend>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className={cn(
                      "flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-1.5 text-center has-[:checked]:border-primary has-[:checked]:bg-primary/12 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                    )}
                  >
                    <input
                      type="radio"
                      name={`score-${t.userId}`}
                      value={n}
                      checked={state.score === n}
                      onChange={() => update(t.userId, { score: n })}
                      className="sr-only"
                      aria-describedby={err ? `err-${t.userId}` : undefined}
                    />
                    <span className="tabular text-lead font-semibold">{n}</span>
                    <span className="text-[11px] leading-tight text-muted-foreground">
                      {SCORE_LABEL[n]}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-col gap-2">
              <Label htmlFor={commentId} className="leading-snug">
                {COMMENT_HINT}
              </Label>
              <Textarea
                id={commentId}
                value={state.comment}
                maxLength={MAX_COMMENT}
                rows={3}
                onChange={(e) => update(t.userId, { comment: e.target.value })}
                onFocus={(e) => {
                  const el = e.currentTarget
                  // Phone keyboards cover the field: bring the card into view once they open.
                  setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300)
                }}
              />
              <span className="tabular self-end text-xs text-muted-foreground">
                {state.comment.length}/{MAX_COMMENT}
              </span>
            </div>
            {err ? (
              <p id={`err-${t.userId}`} className="text-sm text-danger" role="alert">
                {err}
              </p>
            ) : null}
          </Card>
        )
      })}

      {teammates.length ? (
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t bg-background/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
          <Button type="submit" disabled={pending} className="w-full md:w-auto">
            Save ratings
          </Button>
        </div>
      ) : null}
    </form>
  )
}

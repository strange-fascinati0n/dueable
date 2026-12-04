"use client"

import { Loader2, Plus, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { addDays } from "@/lib/format"
import { createProposal, updateProposal } from "../proposal-actions"
import {
  checkOptions,
  clearConfirmText,
  clearedAnswerCount,
  diffOptions,
  MAX_OPTIONS,
  PROPOSAL_SENT,
  type ProposalOption,
  TIME_PASSED,
} from "../proposals"
import {
  AGENDA_TOO_LONG,
  checkMeetingLink,
  MAX_AGENDA,
  MAX_LOCATION,
  MAX_TITLE,
  TITLE_REQUIRED,
} from "../service"

export type OptionRow = { key: string; id: string | null; day: string; start: string; end: string }

export type ProposalFormInitial = {
  title: string
  options: OptionRow[]
  location: string
  meetingUrl: string
  agenda: string
}

type Errors = {
  title?: string
  options?: { index: number | null; text: string }
  link?: string
  agenda?: string
}

export function ProposalForm({
  projectId,
  proposalId,
  initial,
  existing = [],
  answerCounts = {},
  cancelHref,
  nextDefault,
  nowMs,
}: {
  projectId: string
  proposalId?: string
  initial: ProposalFormInitial
  /** Active options as saved (edit only). */
  existing?: ProposalOption[]
  /** Answers per saved option (edit only), for the "will be cleared" confirm. */
  answerCounts?: Record<string, number>
  cancelHref: string
  /** Times for a newly added row (day after the last one). */
  nextDefault: { day: string; start: string; end: string }
  /** Server time when the page rendered (which saved times have passed). */
  nowMs: number
}) {
  const id = useId()
  const router = useRouter()
  const { run, pending } = useAction()
  const [v, setV] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [confirm, setConfirm] = useState<string | null>(null)
  const keyRef = useRef(initial.options.length)

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  const passedIds = new Set(existing.filter((o) => o.startsAt.getTime() <= nowMs).map((o) => o.id))

  function set<K extends "title" | "location" | "meetingUrl" | "agenda">(k: K, value: string) {
    setV((s) => ({ ...s, [k]: value }))
    setDirty(true)
  }
  function setOption(key: string, patch: Partial<OptionRow>) {
    setV((s) => ({ ...s, options: s.options.map((o) => (o.key === key ? { ...o, ...patch } : o)) }))
    setDirty(true)
  }
  function addOption() {
    const last = v.options.at(-1)
    keyRef.current += 1
    const next: OptionRow = {
      key: `new-${keyRef.current}`,
      id: null,
      // The day after the last row (a fresh form: the day after the first default).
      day: last?.day ? addDays(last.day, 1) : nextDefault.day,
      start: last?.start ?? nextDefault.start,
      end: last?.end ?? nextDefault.end,
    }
    setV((s) => ({ ...s, options: [...s.options, next] }))
    setDirty(true)
  }
  function removeOption(key: string) {
    setV((s) => ({ ...s, options: s.options.filter((o) => o.key !== key) }))
    setDirty(true)
  }

  function validate() {
    const next: Errors = {}
    if (!v.title.trim()) next.title = TITLE_REQUIRED
    const checked = checkOptions(v.options, existing, new Date())
    if (!checked.ok) next.options = { index: checked.index, text: checked.error }
    const link = checkMeetingLink(v.meetingUrl)
    if (!link.ok) next.link = link.error
    if (v.agenda.length > MAX_AGENDA) next.agenda = AGENDA_TOO_LONG
    setErrors(next)
    return { ok: Object.keys(next).length === 0, checked }
  }

  function save() {
    const payload = {
      projectId,
      title: v.title,
      location: v.location,
      meetingUrl: v.meetingUrl,
      agenda: v.agenda,
      options: v.options.map(({ id, day, start, end }) => ({ id, day, start, end })),
    }
    run<{ id: string }>(
      () => (proposalId ? updateProposal({ ...payload, proposalId }) : createProposal(payload)),
      {
        refresh: false,
        onSuccess: (d) => {
          setDirty(false)
          toast.success(proposalId ? "Changes saved" : PROPOSAL_SENT)
          router.push(`/p/${projectId}/meetings/proposals/${d.id}`)
          router.refresh()
        },
      },
    )
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const { ok, checked } = validate()
    if (!ok || !checked.ok) return
    if (proposalId) {
      const diff = diffOptions(existing, v.options, checked.options)
      const cleared = clearedAnswerCount(diff.changed, new Map(Object.entries(answerCounts)))
      if (cleared > 0) {
        setConfirm(clearConfirmText(diff.changed.length, cleared))
        return
      }
    }
    save()
  }

  const optionsErr = errors.options
  const rowErr = (i: number) => (optionsErr && optionsErr.index === i ? optionsErr.text : null)

  return (
    <form onSubmit={submit} className="flex max-w-2xl min-w-0 flex-col gap-6" noValidate>
      <h1 className="text-display">{proposalId ? "Edit proposal" : "Propose times"}</h1>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={v.title}
          maxLength={MAX_TITLE}
          placeholder="e.g. Defense prep"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? `${id}-title-err` : undefined}
          onChange={(e) => set("title", e.target.value)}
        />
        {errors.title ? (
          <p id={`${id}-title-err`} className="text-sm text-danger" role="alert">
            {errors.title}
          </p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Times to choose from (Philippine time)</legend>
        <ol className="flex flex-col gap-3">
          {v.options.map((o, i) => {
            // A saved time that has passed stays as-is (read-only); it can still be removed.
            const passed = Boolean(o.id && passedIds.has(o.id))
            const err = rowErr(i)
            const n = i + 1
            return (
              <li key={o.key} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Option {n}</span>
                  {v.options.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 md:min-h-8"
                      onClick={() => removeOption(o.key)}
                    >
                      <X aria-hidden /> Remove option
                      <span className="sr-only"> {n}</span>
                    </Button>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <div className="col-span-2 flex flex-col gap-1.5 sm:col-span-1">
                    <Label
                      htmlFor={`${id}-${o.key}-date`}
                      className="text-xs text-muted-foreground"
                    >
                      Date
                    </Label>
                    <Input
                      id={`${id}-${o.key}-date`}
                      type="date"
                      value={o.day}
                      disabled={passed}
                      aria-invalid={Boolean(err)}
                      onChange={(e) => setOption(o.key, { day: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label
                      htmlFor={`${id}-${o.key}-start`}
                      className="text-xs text-muted-foreground"
                    >
                      Start time
                    </Label>
                    <Input
                      id={`${id}-${o.key}-start`}
                      type="time"
                      value={o.start}
                      disabled={passed}
                      aria-invalid={Boolean(err)}
                      onChange={(e) => setOption(o.key, { start: e.target.value })}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor={`${id}-${o.key}-end`} className="text-xs text-muted-foreground">
                      End time
                    </Label>
                    <Input
                      id={`${id}-${o.key}-end`}
                      type="time"
                      value={o.end}
                      disabled={passed}
                      aria-invalid={Boolean(err)}
                      onChange={(e) => setOption(o.key, { end: e.target.value })}
                    />
                  </div>
                </div>
                {passed ? <p className="text-sm text-muted-foreground">{TIME_PASSED}</p> : null}
                {err ? (
                  <p className="text-sm text-danger" role="alert">
                    {err}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ol>
        {optionsErr && optionsErr.index === null ? (
          <p className="text-sm text-danger" role="alert">
            {optionsErr.text}
          </p>
        ) : null}
        {v.options.length < MAX_OPTIONS ? (
          <Button
            type="button"
            variant="link"
            className="min-h-11 self-start px-0"
            onClick={addOption}
          >
            <Plus aria-hidden /> Add another time
          </Button>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-location`}>
          Location <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={`${id}-location`}
          value={v.location}
          maxLength={MAX_LOCATION}
          placeholder="e.g. Room 304, Barangay Hall"
          onChange={(e) => set("location", e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-link`}>
          Online link <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={`${id}-link`}
          type="url"
          inputMode="url"
          value={v.meetingUrl}
          placeholder="https://"
          aria-invalid={Boolean(errors.link)}
          aria-describedby={errors.link ? `${id}-link-err` : undefined}
          onChange={(e) => set("meetingUrl", e.target.value)}
        />
        {errors.link ? (
          <p id={`${id}-link-err`} className="text-sm text-danger" role="alert">
            {errors.link}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            You can add a Google Meet link when you make it official.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-agenda`}>
          Agenda <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id={`${id}-agenda`}
          value={v.agenda}
          maxLength={MAX_AGENDA}
          rows={5}
          aria-invalid={Boolean(errors.agenda)}
          onChange={(e) => set("agenda", e.target.value)}
        />
        <span className="tabular self-end text-xs text-muted-foreground">
          {v.agenda.length.toLocaleString("en-US")}/4,000
        </span>
        {errors.agenda ? (
          <p className="text-sm text-danger" role="alert">
            {errors.agenda}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {proposalId ? "Save changes" : "Send proposal"}
        </Button>
        <Button asChild variant="outline">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm ?? ""}
        confirmLabel="Change time"
        onConfirm={() => {
          setConfirm(null)
          save()
        }}
      />
    </form>
  )
}

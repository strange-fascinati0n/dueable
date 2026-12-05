"use client"

import { Loader2, Sparkles } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useState } from "react"
import { useAction } from "@/components/use-action"
import { AiBadge } from "@/components/ai-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { draftReportSummary } from "@/features/copilot/actions"
import { AI_LABEL, RESTING } from "@/features/copilot/budget"
import { MAX_SUMMARY } from "@/features/copilot/report-draft"
import { cn } from "@/lib/utils"
import { createReport, previewReport, updateReport } from "../actions"
import {
  checkRange,
  defaultTitle,
  MAX_NOTE,
  MAX_TITLE,
  NOTE_FIELDS,
  NOTE_TOO_LONG,
  type Notes,
  type ReportData,
  type ReportTemplate,
  SAVED,
  TEMPLATE_CHOICE,
  TEMPLATES,
  TITLE_REQUIRED,
} from "../service"
import { PeriodPicker, type PeriodValue } from "./period-picker"
import { ReportView } from "./report-view"

export type ReportFormInitial = {
  title: string
  period: PeriodValue
  template: ReportTemplate
  notes: Notes
  summary?: string
  summaryAiAssisted?: boolean
}

export function ReportForm({
  projectId,
  reportId,
  initial,
  nowMs,
  cancelHref,
}: {
  projectId: string
  reportId?: string
  initial: ReportFormInitial
  nowMs: number
  cancelHref: string
}) {
  const id = useId()
  const router = useRouter()
  const { run, pending } = useAction()
  const now = new Date(nowMs)
  const [title, setTitle] = useState(initial.title)
  // New reports follow the period's default title until the Leader types their own.
  const [titleEdited, setTitleEdited] = useState(Boolean(reportId))
  const [period, setPeriod] = useState(initial.period)
  const [template, setTemplate] = useState(initial.template)
  const [notes, setNotes] = useState<Record<keyof Notes, string>>({
    highlights: initial.notes.highlights ?? "",
    problems: initial.notes.problems ?? "",
    nextSteps: initial.notes.nextSteps ?? "",
  })
  const [summary, setSummary] = useState(initial.summary ?? "")
  const [summaryAi, setSummaryAi] = useState(Boolean(initial.summaryAiAssisted))
  // Unsaved draft (regenerating replaces only this, never the summary field).
  const [draft, setDraft] = useState<{ text: string; ai: boolean; resting: boolean } | null>(null)
  const drafter = useAction()
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<{ title?: string; notes?: string }>({})
  const [preview, setPreview] = useState<ReportData | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const rangeError = checkRange(period.from, period.to)

  // Native "Leave site?" prompt while there are unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  // Live preview: numbers from the server for the period + template (debounced).
  useEffect(() => {
    if (rangeError) return
    let cancelled = false
    const h = setTimeout(async () => {
      setPreviewing(true)
      const res = await previewReport({ projectId, from: period.from, to: period.to, template })
      if (cancelled) return
      setPreviewing(false)
      if (res.ok) setPreview(res.data)
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(h)
    }
  }, [projectId, period.from, period.to, template, rangeError])

  const change = () => setDirty(true)
  const shownTitle = title.trim() || defaultTitle(period, now)

  function onPeriod(v: PeriodValue) {
    setPeriod(v)
    change()
    if (!titleEdited && checkRange(v.from, v.to) === null) setTitle(defaultTitle(v, now))
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: typeof errors = {}
    if (!title.trim()) next.title = TITLE_REQUIRED
    if (NOTE_FIELDS.some((f) => notes[f.key].length > MAX_NOTE)) next.notes = NOTE_TOO_LONG
    if (summary.length > MAX_SUMMARY) next.notes = "Keep the summary under 4,000 characters."
    setErrors(next)
    if (next.title || next.notes || rangeError) return
    const payload = {
      projectId,
      title,
      from: period.from,
      to: period.to,
      template,
      highlights: notes.highlights,
      problems: notes.problems,
      nextSteps: notes.nextSteps,
      summary,
      summaryAiAssisted: summaryAi && Boolean(summary.trim()),
    }
    run(() => (reportId ? updateReport({ ...payload, reportId }) : createReport(payload)), {
      success: SAVED,
      refresh: false,
      onSuccess: (d) => {
        setDirty(false)
        router.push(`/p/${projectId}/reports/${d.id}`)
        router.refresh()
      },
    })
  }

  return (
    <div className="grid gap-8 xl:grid-cols-2 xl:items-start">
      <form onSubmit={submit} className="flex min-w-0 flex-col gap-6" noValidate>
        <h1 className="text-display">{reportId ? "Edit report" : "New report"}</h1>

        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-title`}>Title</Label>
          <Input
            id={`${id}-title`}
            value={title}
            maxLength={MAX_TITLE}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? `${id}-title-err` : undefined}
            onChange={(e) => {
              setTitle(e.target.value)
              setTitleEdited(true)
              change()
            }}
          />
          {errors.title ? (
            <p id={`${id}-title-err`} className="text-sm text-danger" role="alert">
              {errors.title}
            </p>
          ) : null}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Period</legend>
          <PeriodPicker value={period} onChange={onPeriod} nowMs={nowMs} />
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Template</legend>
          {TEMPLATES.map((t) => (
            <label
              key={t}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm",
                template === t && "border-primary bg-primary/5",
              )}
            >
              <input
                type="radio"
                name={`${id}-template`}
                value={t}
                checked={template === t}
                onChange={() => {
                  setTemplate(t)
                  change()
                }}
                className="size-4 accent-primary"
              />
              <span>
                <span className="font-medium">{TEMPLATE_CHOICE[t].label}</span>
                <span className="text-muted-foreground"> — {TEMPLATE_CHOICE[t].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor={`${id}-summary`}>Summary</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={drafter.pending || Boolean(rangeError)}
              onClick={() =>
                drafter.run(
                  () =>
                    draftReportSummary({ projectId, from: period.from, to: period.to, template }),
                  {
                    refresh: false,
                    onSuccess: (d) =>
                      setDraft({ text: d.text, ai: d.kind === "ai", resting: d.resting }),
                  },
                )
              }
            >
              {drafter.pending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Sparkles aria-hidden />
              )}
              {drafter.pending ? "Drafting…" : "Draft summary with AI"}
              {drafter.pending ? null : <AiBadge />}
            </Button>
          </div>
          {draft ? (
            <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                {draft.ai ? (
                  <>
                    <Sparkles className="size-3.5" aria-hidden /> {AI_LABEL}
                  </>
                ) : draft.resting ? (
                  RESTING
                ) : (
                  "Basic summary from the report's numbers. Check before using."
                )}
              </p>
              <Textarea
                aria-label="Draft summary"
                value={draft.text}
                maxLength={MAX_SUMMARY}
                rows={10}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSummary(draft.text)
                    setSummaryAi(draft.ai || summaryAi)
                    setDraft(null)
                    change()
                  }}
                >
                  Use this draft
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>
                  Discard
                </Button>
              </div>
            </div>
          ) : null}
          <Textarea
            id={`${id}-summary`}
            value={summary}
            maxLength={MAX_SUMMARY}
            rows={6}
            placeholder="Optional narrative for your adviser or funder"
            onChange={(e) => {
              setSummary(e.target.value)
              if (!e.target.value.trim()) setSummaryAi(false)
              change()
            }}
          />
          <span className="tabular self-end text-xs text-muted-foreground">
            {summary.length.toLocaleString("en-US")}/4,000
          </span>
        </div>

        {NOTE_FIELDS.map((f) => (
          <div key={f.key} className="flex flex-col gap-2">
            <Label htmlFor={`${id}-${f.key}`}>{f.label}</Label>
            <Textarea
              id={`${id}-${f.key}`}
              value={notes[f.key]}
              maxLength={MAX_NOTE}
              rows={4}
              onChange={(e) => {
                setNotes((n) => ({ ...n, [f.key]: e.target.value }))
                change()
              }}
            />
            <span className="tabular self-end text-xs text-muted-foreground">
              {notes[f.key].length.toLocaleString("en-US")}/2,000
            </span>
          </div>
        ))}
        {errors.notes ? (
          <p className="text-sm text-danger" role="alert">
            {errors.notes}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Save report
          </Button>
          <Button asChild variant="outline">
            <Link href={cancelHref}>Cancel</Link>
          </Button>
        </div>
      </form>

      <section className="flex min-w-0 flex-col gap-3" aria-labelledby={`${id}-preview`}>
        <h2 id={`${id}-preview`} className="text-sm font-medium text-muted-foreground">
          Preview{" "}
          {previewing ? <Loader2 className="inline size-3.5 animate-spin" aria-hidden /> : null}
        </h2>
        <div className="rounded-xl border border-dashed p-4" aria-busy={previewing}>
          {preview ? (
            <ReportView
              data={{
                ...preview,
                notes: {
                  highlights: notes.highlights.trim() || null,
                  problems: notes.problems.trim() || null,
                  nextSteps: notes.nextSteps.trim() || null,
                },
                summaryText: summary.trim() || null,
                summaryAiBy: summaryAi && summary.trim() ? preview.preparedBy : null,
              }}
              title={shownTitle}
              showEmptyNotes
              preview
            />
          ) : (
            <div className="flex flex-col gap-3" aria-label="Loading preview">
              <Skeleton className="h-9 w-2/3" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

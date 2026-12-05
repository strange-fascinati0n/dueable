"use client"

import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { AiBadge } from "@/components/ai-badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/use-action"
import { saveMinutes } from "@/features/meetings/actions"
import { MAX_DECISION } from "@/features/meetings/schema"
import { useIsMobile } from "@/hooks/use-mobile"
import { generateMinutes, type SaveMinutesResult, saveGeneratedMinutes } from "../actions"
import { AI_LABEL } from "../budget"
import {
  MAX_ITEMS,
  MAX_MINUTES_CHARS,
  MAX_NOTES,
  MAX_TITLE,
  MINUTES_RESTING,
  savedMinutesText,
} from "../extract"

export const GENERATE_MINUTES = "Generate minutes with AI"

const SELECT_CLS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm pointer-coarse:h-11"

type Item = {
  key: number
  checked: boolean
  title: string
  assigneeId: string
  dueDate: string
  hint: string | null
}
type Decision = { key: number; checked: boolean; text: string }
type Step = "notes" | "review"

let nextKey = 1
const emptyItem = (): Item => ({
  key: nextKey++,
  checked: true,
  title: "",
  assigneeId: "",
  dueDate: "",
  hint: null,
})
const emptyDecision = (): Decision => ({ key: nextKey++, checked: true, text: "" })

type Props = {
  projectId: string
  meetingId: string
  minutes: string
  people: { userId: string; name: string }[]
}

/**
 * Rough notes → "Generate" → review tidy minutes, decisions and action items → "Save all"
 * (Leaders, ended meetings; nothing is saved before Save all).
 */
export function GenerateMinutesButton(props: Props) {
  const [open, setOpen] = useState(false)
  const mobile = useIsMobile()
  // Lives on the page (not in the closed sheet), so the toast's Undo still works.
  const undo = useAction()
  const onSaved = (d: SaveMinutesResult) => {
    const previous = d.previous
    setOpen(false)
    toast.success(savedMinutesText(d.decisions, d.tasks), {
      duration: previous ? 8000 : undefined,
      description: previous ? "Undo brings back the old minutes." : undefined,
      action: previous
        ? {
            label: "Undo",
            onClick: () =>
              undo.run(
                () =>
                  saveMinutes({
                    projectId: props.projectId,
                    meetingId: props.meetingId,
                    minutes: previous,
                  }),
                { success: "Old minutes restored" },
              ),
          }
        : undefined,
    })
  }
  const body = open ? (
    <MinutesBody {...props} onDone={() => setOpen(false)} onSaved={onSaved} />
  ) : null
  return (
    <>
      <Button className="self-start" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden /> {GENERATE_MINUTES}
        <AiBadge className="bg-primary-foreground/90" />
      </Button>
      {mobile ? (
        <Sheet open={open} onOpenChange={setOpen}>
          {/* Full height on phones; the form scrolls and Save all stays reachable at the bottom. */}
          <SheetContent side="bottom" className="flex h-dvh max-h-dvh flex-col gap-0 p-0">
            <SheetHeader className="border-b">
              <SheetTitle>{GENERATE_MINUTES}</SheetTitle>
            </SheetHeader>
            <div className="flex min-h-0 flex-1 flex-col">{body}</div>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-2xl">
            <DialogHeader className="border-b p-4">
              <DialogTitle>{GENERATE_MINUTES}</DialogTitle>
            </DialogHeader>
            <div className="flex min-h-0 flex-1 flex-col">{body}</div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

function MinutesBody({
  projectId,
  meetingId,
  minutes,
  people,
  onDone,
  onSaved,
}: Props & { onDone: () => void; onSaved: (d: SaveMinutesResult) => void }) {
  const id = useId()
  const generator = useAction()
  const saver = useAction()
  const [step, setStep] = useState<Step>("notes")
  const [notes, setNotes] = useState(minutes)
  const [error, setError] = useState<string | null>(null)
  const [ai, setAi] = useState(false)
  const [draft, setDraft] = useState("")
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [items, setItems] = useState<Item[]>([])
  const hadMinutes = Boolean(minutes.trim())

  const generate = () => {
    if (!notes.trim()) {
      setError("Paste or type your notes first.")
      return
    }
    setError(null)
    generator.run(() => generateMinutes({ projectId, meetingId, notes }), {
      refresh: false,
      onSuccess: (res) => {
        if (res.kind === "ok") {
          setAi(true)
          setDraft(res.result.minutes)
          setDecisions(
            res.result.decisions.map((text) => ({ key: nextKey++, checked: true, text })),
          )
          setItems(
            res.result.items.map((it) => ({
              key: nextKey++,
              checked: true,
              title: it.title,
              assigneeId: it.assigneeId ?? "",
              dueDate: it.dueDate ?? "",
              hint: it.hint,
            })),
          )
        } else {
          // Resting, error or a rejected draft: the notes unchanged + manual rows.
          setAi(false)
          setDraft(notes.trim())
          setDecisions([emptyDecision()])
          setItems([emptyItem()])
        }
        setStep("review")
      },
    })
  }

  const keptDecisions = decisions.filter((d) => d.checked && d.text.trim())
  const keptItems = items.filter((r) => r.checked && r.title.trim())

  const save = () =>
    saver.run(
      () =>
        saveGeneratedMinutes({
          projectId,
          meetingId,
          minutes: draft,
          aiAssisted: ai,
          decisions: keptDecisions.map((d) => d.text),
          items: keptItems.map((r) => ({
            title: r.title.trim(),
            assigneeId: r.assigneeId || null,
            dueDate: r.dueDate || null,
          })),
        }),
      { onSuccess: onSaved },
    )

  const updateItem = (key: number, patch: Partial<Item>) =>
    setItems((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const updateDecision = (key: number, patch: Partial<Decision>) =>
    setDecisions((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  if (step === "notes") {
    return (
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          generate()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
          <Label htmlFor={`${id}-notes`}>Your rough notes</Label>
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            Bullet points in English or Filipino are fine.
          </p>
          <Textarea
            id={`${id}-notes`}
            value={notes}
            maxLength={MAX_NOTES}
            rows={8}
            className="min-h-40 flex-1"
            aria-describedby={`${id}-hint`}
            aria-invalid={Boolean(error)}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Only these notes, members&apos; names and the meeting date go to the AI, when you tap
              Generate.
            </span>
            <span className="tabular">
              {notes.length.toLocaleString("en-US")}/{MAX_NOTES.toLocaleString("en-US")}
            </span>
          </div>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="pb-safe flex flex-wrap gap-2 border-t bg-background p-4">
          <Button type="submit" disabled={generator.pending}>
            {generator.pending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Sparkles aria-hidden />
            )}
            {generator.pending ? "Generating…" : "Generate"}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {ai ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <AiBadge /> {AI_LABEL}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground" role="status">
            {MINUTES_RESTING}
          </p>
        )}

        <section className="flex flex-col gap-2" aria-labelledby={`${id}-min`}>
          <Label id={`${id}-min`} htmlFor={`${id}-draft`} className="text-sm font-semibold">
            Minutes
          </Label>
          <Textarea
            id={`${id}-draft`}
            value={draft}
            maxLength={MAX_MINUTES_CHARS}
            rows={10}
            onChange={(e) => setDraft(e.target.value)}
          />
        </section>

        <section className="flex flex-col gap-2" aria-label="Decisions">
          <h3 className="text-sm font-semibold">Decisions</h3>
          {decisions.length ? (
            <ul className="flex flex-col gap-2">
              {decisions.map((d, i) => (
                <li key={d.key} className="flex items-center gap-2">
                  <Checkbox
                    checked={d.checked}
                    aria-label={`Include decision ${i + 1}`}
                    onCheckedChange={(c) => updateDecision(d.key, { checked: c === true })}
                  />
                  <Input
                    aria-label={`Decision ${i + 1}`}
                    value={d.text}
                    maxLength={MAX_DECISION}
                    placeholder="What the group agreed on"
                    onChange={(e) => updateDecision(d.key, { text: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove decision ${i + 1}`}
                    onClick={() => setDecisions((ds) => ds.filter((x) => x.key !== d.key))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No decisions found.</p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={decisions.length >= MAX_ITEMS}
            onClick={() => setDecisions((ds) => [...ds, emptyDecision()])}
          >
            <Plus aria-hidden /> Add decision
          </Button>
        </section>

        <section className="flex flex-col gap-2" aria-label="Action items">
          <h3 className="text-sm font-semibold">Action items</h3>
          {items.length ? (
            <ul className="flex flex-col gap-3">
              {items.map((r, i) => (
                <li key={r.key} className="flex gap-2 rounded-lg border p-3">
                  <Checkbox
                    className="mt-2.5"
                    checked={r.checked}
                    aria-label={`Include item ${i + 1}`}
                    onCheckedChange={(c) => updateItem(r.key, { checked: c === true })}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Input
                      aria-label={`Task title ${i + 1}`}
                      value={r.title}
                      maxLength={MAX_TITLE}
                      placeholder="Task title"
                      onChange={(e) => updateItem(r.key, { title: e.target.value })}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select
                        aria-label={`Assignee ${i + 1}`}
                        className={SELECT_CLS}
                        value={r.assigneeId}
                        onChange={(e) =>
                          updateItem(r.key, { assigneeId: e.target.value, hint: null })
                        }
                      >
                        <option value="">Unassigned</option>
                        {people.map((p) => (
                          <option key={p.userId} value={p.userId}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        type="date"
                        aria-label={`Due date ${i + 1}`}
                        value={r.dueDate}
                        onChange={(e) => updateItem(r.key, { dueDate: e.target.value })}
                      />
                    </div>
                    {r.hint ? <p className="text-xs text-muted-foreground">{r.hint}</p> : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove item ${i + 1}`}
                    onClick={() => setItems((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No action items found.</p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            disabled={items.length >= MAX_ITEMS}
            onClick={() => setItems((rs) => [...rs, emptyItem()])}
          >
            <Plus aria-hidden /> Add action item
          </Button>
        </section>
      </div>

      <div className="pb-safe flex flex-col gap-1 border-t bg-background p-4">
        <div className="flex flex-wrap gap-2">
          <Button disabled={saver.pending || !draft.trim()} onClick={save}>
            {saver.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Save all
          </Button>
          <Button variant="ghost" onClick={() => setStep("notes")}>
            Back
          </Button>
        </div>
        {hadMinutes ? (
          <p className="text-xs text-muted-foreground">This replaces the saved minutes.</p>
        ) : null}
      </div>
    </div>
  )
}

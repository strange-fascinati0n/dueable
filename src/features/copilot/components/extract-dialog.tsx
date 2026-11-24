"use client"

import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useIsMobile } from "@/hooks/use-mobile"
import { confirmExtract, extractActionItems } from "../actions"
import { AI_LABEL, RESTING } from "../budget"
import { MAX_DECISION, MAX_NOTES, MAX_TITLE, NOTHING_FOUND } from "../extract"

const SELECT_CLS =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm pointer-coarse:h-11"

type Row = {
  key: number
  checked: boolean
  title: string
  assigneeId: string
  dueDate: string
  hint: string | null
}
type Step = "notes" | "review"
type Note = "ai" | "empty" | "resting" | null

let nextKey = 1
const emptyRow = (): Row => ({
  key: nextKey++,
  checked: true,
  title: "",
  assigneeId: "",
  dueDate: "",
  hint: null,
})

/** Meeting minutes → "Find action items" → review → confirm (Leader; nothing saved before). */
export function ExtractButton(props: {
  projectId: string
  meetingId: string
  minutes: string
  people: { userId: string; name: string }[]
}) {
  const [open, setOpen] = useState(false)
  const mobile = useIsMobile()
  const body = open ? <ExtractBody {...props} onDone={() => setOpen(false)} /> : null
  return (
    <>
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <Sparkles aria-hidden /> Find action items
      </Button>
      {mobile ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            className="pb-safe max-h-[92dvh] overflow-y-auto rounded-t-xl"
          >
            <SheetHeader>
              <SheetTitle>Find action items</SheetTitle>
            </SheetHeader>
            <div className="px-4 pb-4">{body}</div>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Find action items</DialogTitle>
            </DialogHeader>
            {body}
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

function ExtractBody({
  projectId,
  meetingId,
  minutes,
  people,
  onDone,
}: {
  projectId: string
  meetingId: string
  minutes: string
  people: { userId: string; name: string }[]
  onDone: () => void
}) {
  const id = useId()
  const finder = useAction()
  const saver = useAction()
  const [step, setStep] = useState<Step>("notes")
  const [notes, setNotes] = useState(minutes)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<Note>(null)
  const [decisions, setDecisions] = useState<string[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [addDecisions, setAddDecisions] = useState(true)

  const find = () => {
    if (!notes.trim()) {
      setError("Paste notes or a transcript first.")
      return
    }
    setError(null)
    finder.run(() => extractActionItems({ projectId, meetingId, notes }), {
      refresh: false,
      onSuccess: (res) => {
        if (res.kind === "noNotes") {
          setError("Paste notes or a transcript first.")
          return
        }
        if (res.kind === "ok") {
          setDecisions(res.result.decisions)
          setRows(
            res.result.items.map((it) => ({
              key: nextKey++,
              checked: true,
              title: it.title,
              assigneeId: it.assigneeId ?? "",
              dueDate: it.dueDate ?? "",
              hint: it.hint,
            })),
          )
          setNote(res.result.items.length ? "ai" : "empty")
        } else {
          setDecisions([])
          setRows(res.kind === "resting" ? [emptyRow()] : [])
          setNote(res.kind)
        }
        setStep("review")
      },
    })
  }

  const chosen = rows.filter((r) => r.checked && r.title.trim())
  const keptDecisions = decisions.map((d) => d.trim()).filter(Boolean)
  const savesDecisions = addDecisions && keptDecisions.length > 0
  const label = chosen.length
    ? `Add ${chosen.length} ${chosen.length === 1 ? "task" : "tasks"}`
    : "Add decisions to the minutes"

  const confirm = () =>
    saver.run(
      () =>
        confirmExtract({
          projectId,
          meetingId,
          decisions: keptDecisions,
          addDecisions,
          items: chosen.map((r) => ({
            title: r.title.trim(),
            assigneeId: r.assigneeId || null,
            dueDate: r.dueDate || null,
          })),
        }),
      {
        onSuccess: (d) => {
          toast.success(
            d.count
              ? `${d.count} ${d.count === 1 ? "task" : "tasks"} added to the board`
              : "Decisions added to the minutes",
          )
          onDone()
        },
      },
    )

  const update = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  if (step === "notes") {
    return (
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          find()
        }}
      >
        <Label htmlFor={`${id}-notes`}>Paste notes or a transcript</Label>
        <Textarea
          id={`${id}-notes`}
          value={notes}
          maxLength={MAX_NOTES}
          rows={8}
          placeholder="Paste the meeting notes here (English, Filipino or Taglish)"
          aria-invalid={Boolean(error)}
          onChange={(e) => setNotes(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Only these notes and members&apos; names are sent to the AI, when you click.</span>
          <span className="tabular">
            {notes.length.toLocaleString("en-US")}/{MAX_NOTES.toLocaleString("en-US")}
          </span>
        </div>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={finder.pending}>
            {finder.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {finder.pending ? "Reading the notes…" : "Find action items"}
          </Button>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {note === "ai" ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="size-3.5" aria-hidden /> {AI_LABEL}
        </p>
      ) : note === "empty" ? (
        <p className="text-sm text-muted-foreground">{NOTHING_FOUND}</p>
      ) : note === "resting" ? (
        <p className="text-sm text-muted-foreground">{RESTING}</p>
      ) : null}

      {decisions.length ? (
        <section className="flex flex-col gap-2" aria-label="Decisions">
          <h3 className="text-sm font-semibold">Decisions</h3>
          <ul className="flex flex-col gap-2">
            {decisions.map((d, i) => (
              <li key={i} className="flex items-center gap-2">
                <Input
                  aria-label={`Decision ${i + 1}`}
                  value={d}
                  maxLength={MAX_DECISION}
                  onChange={(e) =>
                    setDecisions((ds) => ds.map((x, j) => (j === i ? e.target.value : x)))
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove decision ${i + 1}`}
                  onClick={() => setDecisions((ds) => ds.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <Checkbox checked={addDecisions} onCheckedChange={(c) => setAddDecisions(c === true)} />
            Add decisions to the minutes
          </label>
        </section>
      ) : null}

      <section className="flex flex-col gap-2" aria-label="Action items">
        <h3 className="text-sm font-semibold">Action items</h3>
        {rows.length ? (
          <ul className="flex flex-col gap-3">
            {rows.map((r, i) => (
              <li key={r.key} className="flex gap-2 rounded-lg border p-3">
                <Checkbox
                  className="mt-2.5"
                  checked={r.checked}
                  aria-label={`Include item ${i + 1}`}
                  onCheckedChange={(c) => update(r.key, { checked: c === true })}
                />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Input
                    aria-label={`Task title ${i + 1}`}
                    value={r.title}
                    maxLength={MAX_TITLE}
                    placeholder="Task title"
                    onChange={(e) => update(r.key, { title: e.target.value })}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      aria-label={`Assignee ${i + 1}`}
                      className={SELECT_CLS}
                      value={r.assigneeId}
                      onChange={(e) => update(r.key, { assigneeId: e.target.value, hint: null })}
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
                      onChange={(e) => update(r.key, { dueDate: e.target.value })}
                    />
                  </div>
                  {r.hint ? <p className="text-xs text-muted-foreground">{r.hint}</p> : null}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove item ${i + 1}`}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={rows.length >= 20}
          onClick={() => setRows((rs) => [...rs, emptyRow()])}
        >
          <Plus aria-hidden /> Add row
        </Button>
      </section>

      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button disabled={saver.pending || (!chosen.length && !savesDecisions)} onClick={confirm}>
          {saver.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {label}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button variant="ghost" className="ml-auto" onClick={() => setStep("notes")}>
          Edit notes
        </Button>
      </div>
    </div>
  )
}

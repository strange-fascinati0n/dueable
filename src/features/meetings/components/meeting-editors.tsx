"use client"

import { CircleCheck, Loader2, Plus, Trash2 } from "lucide-react"
import Link from "next/link"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatShortDate } from "@/lib/format"
import {
  addActionItem,
  createTaskFromActionItem,
  saveMinutes,
  setActionItemArchived,
  setAttendance,
} from "../actions"
import {
  ATTENDANCE_UPDATED,
  CORRECTION_CHOICES,
  type Correction,
  ITEM_REMOVED,
  ITEM_REQUIRED,
  MAX_ITEM,
  MAX_MINUTES,
  MINUTES_SAVED,
  STATUS_LABEL,
} from "../service"

const SELECT_CLS =
  "h-9 rounded-md border border-input bg-background px-2 text-sm pointer-coarse:h-11 disabled:opacity-50"

/** Leader's per-person correction: Present / Late / Excused / Absent. */
export function AttendanceSelect({
  projectId,
  meetingId,
  userId,
  name,
  value,
  ended,
}: {
  projectId: string
  meetingId: string
  userId: string
  name: string
  value: Correction
  /** Before the end, no row reads "Not checked in" rather than "Absent". */
  ended: boolean
}) {
  const { run, pending } = useAction()
  return (
    <select
      aria-label={`Attendance for ${name}`}
      value={value}
      disabled={pending}
      onChange={(e) =>
        run(
          () =>
            setAttendance({ projectId, meetingId, userId, status: e.target.value as Correction }),
          { success: ATTENDANCE_UPDATED },
        )
      }
      className={`${SELECT_CLS} shrink-0`}
    >
      {CORRECTION_CHOICES.map((c) => (
        <option key={c} value={c}>
          {c === "absent" && !ended ? STATUS_LABEL.pending : STATUS_LABEL[c]}
        </option>
      ))}
    </select>
  )
}

export function MinutesEditor({
  projectId,
  meetingId,
  initial,
}: {
  projectId: string
  meetingId: string
  initial: string
}) {
  const id = useId()
  const { run, pending } = useAction()
  const [text, setText] = useState(initial)
  const dirty = text !== initial
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        run(() => saveMinutes({ projectId, meetingId, minutes: text }), { success: MINUTES_SAVED })
      }}
    >
      <Label htmlFor={`${id}-minutes`} className="sr-only">
        Minutes
      </Label>
      <Textarea
        id={`${id}-minutes`}
        value={text}
        maxLength={MAX_MINUTES}
        rows={6}
        placeholder="What was discussed and decided"
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="submit" variant="outline" disabled={pending || !dirty}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Save minutes
        </Button>
        <span className="tabular text-xs text-muted-foreground">
          {text.length.toLocaleString("en-US")}/10,000
        </span>
      </div>
    </form>
  )
}

export type ActionItemView = {
  id: string
  text: string
  assigneeName: string | null
  dueDate: string | null
  taskNumber: number | null
}

export function ActionItemList({
  projectId,
  meetingId,
  items,
  editable,
  people,
  nowMs,
}: {
  projectId: string
  meetingId: string
  items: ActionItemView[]
  editable: boolean
  people: { userId: string; name: string }[]
  nowMs: number
}) {
  const now = new Date(nowMs)
  const { run, pending } = useAction()

  function remove(itemId: string) {
    run(() => setActionItemArchived({ projectId, meetingId, itemId, archived: true }), {
      onSuccess: () =>
        toast(ITEM_REMOVED, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () =>
              run(() => setActionItemArchived({ projectId, meetingId, itemId, archived: false })),
          },
        }),
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {items.length ? (
        <ul className="flex flex-col divide-y">
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
              <div className="flex min-w-0 flex-1 basis-56 items-start gap-2">
                {it.taskNumber ? (
                  <CircleCheck
                    className="mt-0.5 size-4 shrink-0 text-success"
                    aria-label="Task created"
                  />
                ) : (
                  <span
                    className="mt-1.5 size-2.5 shrink-0 rounded-full border border-muted-foreground"
                    aria-hidden
                  />
                )}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm break-words">{it.text}</span>
                  <span className="flex flex-wrap gap-x-1.5 text-xs text-muted-foreground">
                    <span className="break-words">{it.assigneeName ?? "No one yet"}</span>
                    {it.dueDate ? <span>· Due {formatShortDate(it.dueDate, now)}</span> : null}
                  </span>
                </div>
              </div>
              {it.taskNumber ? (
                <Link
                  href={`/p/${projectId}/tasks?task=${it.taskNumber}`}
                  className="tabular inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline md:min-h-8"
                >
                  #{it.taskNumber}
                </Link>
              ) : editable ? (
                <span className="flex shrink-0 gap-1">
                  <Button
                    variant="outline"
                    className="min-h-11 md:min-h-9"
                    disabled={pending}
                    onClick={() =>
                      run(() => createTaskFromActionItem({ projectId, meetingId, itemId: it.id }), {
                        onSuccess: (d) => toast.success(`Task #${d.number} created`),
                      })
                    }
                  >
                    Create task
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove action item: ${it.text}`}
                    disabled={pending}
                    onClick={() => remove(it.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No action items yet.</p>
      )}
      {editable ? (
        <AddItemForm projectId={projectId} meetingId={meetingId} people={people} />
      ) : null}
    </div>
  )
}

function AddItemForm({
  projectId,
  meetingId,
  people,
}: {
  projectId: string
  meetingId: string
  people: { userId: string; name: string }[]
}) {
  const id = useId()
  const { run, pending } = useAction()
  const [text, setText] = useState("")
  const [assigneeId, setAssigneeId] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-dashed p-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) {
          setError(ITEM_REQUIRED)
          return
        }
        setError(null)
        run(
          () =>
            addActionItem({
              projectId,
              meetingId,
              text,
              assigneeId: assigneeId || null,
              dueDate: dueDate || null,
            }),
          {
            onSuccess: () => {
              setText("")
              setAssigneeId("")
              setDueDate("")
            },
          },
        )
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-text`}>New action item</Label>
        <Input
          id={`${id}-text`}
          value={text}
          maxLength={MAX_ITEM}
          placeholder="e.g. Draft survey questions"
          aria-invalid={Boolean(error)}
          onChange={(e) => setText(e.target.value)}
        />
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={`${id}-who`} className="text-xs text-muted-foreground">
            Assignee
          </Label>
          <select
            id={`${id}-who`}
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className={`${SELECT_CLS} w-full min-w-0`}
          >
            <option value="">No one yet</option>
            {people.map((p) => (
              <option key={p.userId} value={p.userId}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Label htmlFor={`${id}-due`} className="text-xs text-muted-foreground">
            Due date (optional)
          </Label>
          <Input
            id={`${id}-due`}
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
      </div>
      <Button type="submit" variant="outline" className="self-start" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
        Add action item
      </Button>
    </form>
  )
}

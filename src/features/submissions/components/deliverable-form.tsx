"use client"

import { Archive, Loader2, Pencil, Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useIsMobile } from "@/hooks/use-mobile"
import { addDays, manilaTime, manilaToday, manilaDay } from "@/lib/format"
import { createDeliverable, setDeliverableArchived, updateDeliverable } from "../actions"

export type Assignee = { id: string; name: string }
export type EditableDeliverable = {
  id: string
  title: string
  instructions: string | null
  dueAt: Date
  assignMode: "all_members" | "selected"
  assigneeIds: string[]
}

function Form({
  projectId,
  people,
  existing,
  onDone,
}: {
  projectId: string
  people: Assignee[]
  existing?: EditableDeliverable
  onDone: (id?: string) => void
}) {
  const router = useRouter()
  const [mode, setMode] = useState(existing?.assignMode ?? "all_members")
  const [selected, setSelected] = useState<string[]>(existing?.assigneeIds ?? [])
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const fields = {
          title: String(f.get("title") ?? ""),
          instructions: String(f.get("instructions") ?? ""),
          dueDate: String(f.get("dueDate") ?? ""),
          dueTime: String(f.get("dueTime") ?? "23:59"),
          assignMode: mode,
          assigneeIds: mode === "selected" ? selected : [],
        }
        setError(null)
        start(async () => {
          const res = existing
            ? await updateDeliverable({ ...fields, deliverableId: existing.id })
            : await createDeliverable({ ...fields, projectId })
          if (!res.ok) {
            setError(res.error)
            return
          }
          toast.success(existing ? "Changes saved" : "Deliverable created")
          onDone(
            res.data && "id" in (res.data as object) ? (res.data as { id: string }).id : undefined,
          )
          router.refresh()
        })
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="d-title">Title</Label>
        <Input
          id="d-title"
          name="title"
          required
          maxLength={100}
          defaultValue={existing?.title}
          placeholder="Chapter 2 draft"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="d-instructions">
          Instructions <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="d-instructions"
          name="instructions"
          maxLength={2000}
          rows={3}
          defaultValue={existing?.instructions ?? ""}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="d-date">Due date</Label>
          <Input
            id="d-date"
            name="dueDate"
            type="date"
            required
            defaultValue={existing ? manilaDay(existing.dueAt) : addDays(manilaToday(), 7)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="d-time">Due time</Label>
          <Input
            id="d-time"
            name="dueTime"
            type="time"
            required
            defaultValue={existing ? manilaTime(existing.dueAt) : "23:59"}
          />
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Who submits</legend>
        <label className="flex min-h-10 items-center gap-3 text-sm">
          <input
            type="radio"
            name="mode"
            checked={mode === "all_members"}
            onChange={() => setMode("all_members")}
            className="size-4 accent-primary"
          />
          All members
        </label>
        <label className="flex min-h-10 items-center gap-3 text-sm">
          <input
            type="radio"
            name="mode"
            checked={mode === "selected"}
            onChange={() => setMode("selected")}
            className="size-4 accent-primary"
          />
          Selected people
        </label>
        {mode === "selected" ? (
          <div className="flex max-h-48 flex-col overflow-y-auto rounded-md border p-2">
            {people.map((p) => (
              <label key={p.id} className="flex min-h-10 items-center gap-3 text-sm">
                <Checkbox
                  checked={selected.includes(p.id)}
                  onCheckedChange={(v) =>
                    setSelected((s) => (v ? [...s, p.id] : s.filter((x) => x !== p.id)))
                  }
                />
                <span className="truncate" title={p.name}>
                  {p.name}
                </span>
              </label>
            ))}
          </div>
        ) : null}
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="self-end" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {existing ? "Save changes" : "Create deliverable"}
      </Button>
    </form>
  )
}

function Shell({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  children: React.ReactNode
}) {
  const mobile = useIsMobile()
  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="pb-safe max-h-[92dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">{children}</div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

export function NewDeliverableButton({
  projectId,
  people,
  label = "New deliverable",
  defaultOpen = false,
}: {
  projectId: string
  people: Assignee[]
  label?: string
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const router = useRouter()
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> {label}
      </Button>
      <Shell open={open} onOpenChange={setOpen} title="New deliverable">
        <Form
          projectId={projectId}
          people={people}
          onDone={(id) => {
            setOpen(false)
            if (id) router.push(`/p/${projectId}/submissions/${id}`)
          }}
        />
      </Shell>
    </>
  )
}

export function EditDeliverableButtons({
  projectId,
  people,
  existing,
}: {
  projectId: string
  people: Assignee[]
  existing: EditableDeliverable
}) {
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const router = useRouter()
  const [, start] = useTransition()
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Pencil className="size-4" aria-hidden /> Edit
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
        <Archive className="size-4" aria-hidden /> Archive
      </Button>
      <Shell open={open} onOpenChange={setOpen} title="Edit deliverable">
        <Form
          projectId={projectId}
          people={people}
          existing={existing}
          onDone={() => setOpen(false)}
        />
      </Shell>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Archive "${existing.title}"?`}
        description="Its submissions stay viewable under Archived."
        confirmLabel="Archive"
        destructive
        onConfirm={() =>
          start(async () => {
            const res = await setDeliverableArchived({ deliverableId: existing.id, archived: true })
            if (!res.ok) toast.error(res.error)
            else {
              toast.success("Deliverable archived")
              router.push(`/p/${projectId}/submissions`)
              router.refresh()
            }
          })
        }
      />
    </div>
  )
}

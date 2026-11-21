"use client"

import { Loader2 } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { nativeSelect } from "@/features/tasks/components/new-task-dialog"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  createMilestone,
  createPhase,
  setMilestoneArchived,
  setPhaseArchived,
  updateMilestone,
  updatePhase,
} from "../actions"
import { milestoneFields, phaseFields } from "../schema"
import { MILESTONE_REMOVED, type MilestoneRow, PHASE_REMOVED, type PhaseRow } from "../service"

export type Editor =
  { kind: "phase"; phase: PhaseRow | null } | { kind: "milestone"; milestone: MilestoneRow | null }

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
        <SheetContent side="bottom" className="pb-safe max-h-[90dvh] overflow-y-auto rounded-t-xl">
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-danger">
      {message}
    </p>
  ) : null
}

function PhaseForm({
  projectId,
  phase,
  today,
  onDone,
}: {
  projectId: string
  phase: PhaseRow | null
  today: string
  onDone: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const values = {
          name: String(f.get("name") ?? ""),
          startDate: String(f.get("startDate") ?? ""),
          endDate: String(f.get("endDate") ?? ""),
        }
        const check = phaseFields.safeParse(values)
        if (!check.success) {
          setError(check.error.issues[0]?.message ?? "Please check the form.")
          return
        }
        setError(null)
        start(async () => {
          const res = phase
            ? await updatePhase({ phaseId: phase.id, ...values })
            : await createPhase({ projectId, ...values })
          if (!res.ok) {
            setError(res.error)
            return
          }
          onDone()
        })
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ph-name">Name</Label>
        <Input
          id="ph-name"
          name="name"
          maxLength={60}
          defaultValue={phase?.name ?? ""}
          placeholder="Data gathering"
          autoFocus
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ph-start">Start date</Label>
          <Input
            id="ph-start"
            name="startDate"
            type="date"
            defaultValue={phase?.startDate ?? today}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ph-end">End date</Label>
          <Input id="ph-end" name="endDate" type="date" defaultValue={phase?.endDate ?? today} />
        </div>
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {phase ? (
          <Button
            type="button"
            variant="ghost"
            className="text-danger hover:text-danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await setPhaseArchived({ phaseId: phase.id, archived: true })
                if (!res.ok) {
                  setError(res.error)
                  return
                }
                onDone()
                toast(PHASE_REMOVED, {
                  duration: 5000,
                  action: {
                    label: "Undo",
                    onClick: () => void setPhaseArchived({ phaseId: phase.id, archived: false }),
                  },
                })
              })
            }
          >
            Remove phase
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save
        </Button>
      </div>
    </form>
  )
}

function MilestoneForm({
  projectId,
  milestone,
  today,
  deliverables,
  onDone,
}: {
  projectId: string
  milestone: MilestoneRow | null
  today: string
  deliverables: { id: string; title: string }[]
  onDone: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const values = {
          name: String(f.get("name") ?? ""),
          date: String(f.get("date") ?? ""),
          deliverableId: String(f.get("deliverableId") ?? "") || null,
        }
        const check = milestoneFields.safeParse(values)
        if (!check.success) {
          setError(check.error.issues[0]?.message ?? "Please check the form.")
          return
        }
        setError(null)
        start(async () => {
          const res = milestone
            ? await updateMilestone({ milestoneId: milestone.id, ...values })
            : await createMilestone({ projectId, ...values })
          if (!res.ok) {
            setError(res.error)
            return
          }
          onDone()
        })
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ms-name">Name</Label>
        <Input
          id="ms-name"
          name="name"
          maxLength={80}
          defaultValue={milestone?.name ?? ""}
          placeholder="Final defense"
          autoFocus
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ms-date">Date</Label>
        <Input id="ms-date" name="date" type="date" defaultValue={milestone?.date ?? today} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ms-deliverable">Linked deliverable</Label>
        <select
          id="ms-deliverable"
          name="deliverableId"
          defaultValue={milestone?.deliverableId ?? ""}
          className={nativeSelect}
        >
          <option value="">None</option>
          {deliverables.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
        {milestone?.deliverableId && milestone.deliverableTitle ? (
          <Link
            href={`/p/${projectId}/submissions/${milestone.deliverableId}`}
            className="self-start text-sm text-primary underline-offset-4 hover:underline"
          >
            Open deliverable
          </Link>
        ) : null}
      </div>
      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {milestone ? (
          <Button
            type="button"
            variant="ghost"
            className="text-danger hover:text-danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await setMilestoneArchived({
                  milestoneId: milestone.id,
                  archived: true,
                })
                if (!res.ok) {
                  setError(res.error)
                  return
                }
                onDone()
                toast(MILESTONE_REMOVED, {
                  duration: 5000,
                  action: {
                    label: "Undo",
                    onClick: () =>
                      void setMilestoneArchived({ milestoneId: milestone.id, archived: false }),
                  },
                })
              })
            }
          >
            Remove milestone
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Save
        </Button>
      </div>
    </form>
  )
}

export function TimelineEditor({
  editor,
  onClose,
  projectId,
  today,
  deliverables,
}: {
  editor: Editor | null
  onClose: () => void
  projectId: string
  today: string
  deliverables: { id: string; title: string }[]
}) {
  const title = !editor
    ? ""
    : editor.kind === "phase"
      ? editor.phase
        ? "Edit phase"
        : "Add phase"
      : editor.milestone
        ? "Edit milestone"
        : "Add milestone"
  return (
    <Shell open={Boolean(editor)} onOpenChange={(o) => !o && onClose()} title={title}>
      {editor?.kind === "phase" ? (
        <PhaseForm
          key={editor.phase?.id ?? "new"}
          projectId={projectId}
          phase={editor.phase}
          today={today}
          onDone={onClose}
        />
      ) : editor?.kind === "milestone" ? (
        <MilestoneForm
          key={editor.milestone?.id ?? "new"}
          projectId={projectId}
          milestone={editor.milestone}
          today={today}
          deliverables={deliverables}
          onDone={onClose}
        />
      ) : null}
    </Shell>
  )
}

"use client"

import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import type { TaskPriority, TaskStatus } from "@/server/db/schema"
import { createTask } from "../actions"
import type { Assignable, Viewer } from "./tasks-view"

export const nativeSelect =
  "h-9 w-full rounded-md border border-input bg-transparent px-2.5 text-sm pointer-coarse:h-11 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"

function NewTaskForm({
  projectId,
  status,
  members,
  viewer,
  onDone,
}: {
  projectId: string
  status: TaskStatus
  members: Assignable[]
  viewer: Viewer
  onDone: () => void
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const options = viewer.role === "leader" ? members : members.filter((m) => m.id === viewer.id)

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        setError(null)
        start(async () => {
          const res = await createTask({
            projectId,
            title: String(f.get("title") ?? ""),
            assigneeId: String(f.get("assignee") ?? "") || null,
            dueDate: String(f.get("due") ?? "") || null,
            priority: String(f.get("priority") ?? "medium") as TaskPriority,
            status,
          })
          if (!res.ok) {
            setError(res.error)
            return
          }
          toast.success(`Created #${res.data.number}`)
          onDone()
          router.refresh()
        })
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="nt-title">Title</Label>
        <Input id="nt-title" name="title" required maxLength={120} autoFocus />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="nt-assignee">Assignee</Label>
        <select
          id="nt-assignee"
          name="assignee"
          defaultValue={viewer.role === "member" ? viewer.id : ""}
          className={nativeSelect}
        >
          <option value="">Unassigned</option>
          {options.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nt-due">Due date</Label>
          <Input id="nt-due" name="due" type="date" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nt-priority">Priority</Label>
          <select id="nt-priority" name="priority" defaultValue="medium" className={nativeSelect}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="self-end">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Create task
      </Button>
    </form>
  )
}

export function NewTaskDialog(props: {
  projectId: string
  open: boolean
  status: TaskStatus
  onOpenChange: (open: boolean) => void
  members: Assignable[]
  viewer: Viewer
}) {
  const mobile = useIsMobile()
  const form = (
    <NewTaskForm
      projectId={props.projectId}
      status={props.status}
      members={props.members}
      viewer={props.viewer}
      onDone={() => props.onOpenChange(false)}
    />
  )
  if (mobile) {
    return (
      <Sheet open={props.open} onOpenChange={props.onOpenChange}>
        <SheetContent side="bottom" className="pb-safe max-h-[90dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>New task</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4">{form}</div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  )
}

"use client"

import { Archive, Loader2 } from "lucide-react"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useAction } from "@/components/use-action"
import { archiveProject, updateProject } from "../actions"

export function SettingsForm({
  projectId,
  name,
  description,
  archived,
}: {
  projectId: string
  name: string
  description: string | null
  archived: boolean
}) {
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState(false)

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-4 shadow-card">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void run(
              () =>
                updateProject({
                  projectId,
                  name: String(f.get("name") ?? ""),
                  description: String(f.get("description") ?? ""),
                }),
              { success: "Saved" },
            )
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              name="name"
              defaultValue={name}
              required
              maxLength={60}
              disabled={archived}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">
              Description <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="description"
              name="description"
              defaultValue={description ?? ""}
              maxLength={280}
              rows={3}
              disabled={archived}
            />
          </div>
          <Button type="submit" className="self-start" disabled={pending || archived}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Save
          </Button>
        </form>
      </Card>

      {!archived ? (
        <Card className="flex flex-col gap-3 border-danger/40 p-4 shadow-card">
          <h2 className="text-lead font-semibold text-danger">Danger zone</h2>
          <p className="text-sm text-muted-foreground">
            Archiving makes the project read-only for everyone. You can restore it later.
          </p>
          <Button variant="destructive" className="self-start" onClick={() => setConfirm(true)}>
            <Archive className="size-4" aria-hidden /> Archive project
          </Button>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Archive ${name}?`}
        description="It becomes read-only for everyone. You can restore it from Your projects."
        confirmLabel="Archive"
        destructive
        onConfirm={() =>
          void run(() => archiveProject({ projectId }), { success: "Project archived" })
        }
      />
    </div>
  )
}

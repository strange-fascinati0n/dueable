"use client"

import { Archive, HardDrive, Loader2 } from "lucide-react"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useShell } from "@/components/shell/shell-context"
import { useAction } from "@/components/use-action"
import { DEMO_HELPER } from "@/features/demo/service"
import {
  ConfirmItsYouDialog,
  reconfirmReturnPath,
  useReconfirmReturn,
} from "@/features/account/components/confirm-its-you"
import { reconfirmText } from "@/features/account/service"
import { archiveProject, updateProject } from "../actions"
import { ExportCard } from "./export-card"
import { SchoolFields } from "./school-fields"

export function SettingsForm({
  projectId,
  name,
  description,
  school,
  section,
  storageLine,
  archived,
  devLogin = false,
}: {
  projectId: string
  name: string
  description: string | null
  school: string | null
  section: string | null
  /** "This project: 120 MB · Dueable: 2.1 GB of 8 GB used". */
  storageLine: string
  archived: boolean
  devLogin?: boolean
}) {
  const { run, pending } = useAction()
  const [confirm, setConfirm] = useState(false)
  const [reconfirm, setReconfirm] = useState(false)
  // Back from Confirm it's you: reopen the Archive confirmation (one more click).
  useReconfirmReturn("archive", () => setConfirm(true))
  // Shared demo: rename/archive would change the demo for everyone until the daily reset.
  const demo = useShell().user.isDemo
  const locked = archived || demo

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
                  school: String(f.get("school") ?? ""),
                  section: String(f.get("section") ?? ""),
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
              disabled={locked}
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
              disabled={locked}
            />
          </div>
          <SchoolFields school={school} section={section} disabled={locked} />
          <Button type="submit" className="self-start" disabled={pending || locked}>
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Save
          </Button>
          {demo ? <p className="text-xs text-muted-foreground">{DEMO_HELPER}</p> : null}
        </form>
      </Card>

      <Card className="flex flex-row items-start gap-3 p-4 shadow-card">
        <HardDrive className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="font-semibold">Storage used</h2>
          <p className="text-sm break-words text-muted-foreground">{storageLine}</p>
        </div>
      </Card>

      <ExportCard projectId={projectId} demo={demo} />

      {!archived ? (
        <Card className="flex flex-col gap-3 border-danger/40 p-4 shadow-card">
          <h2 className="text-lead font-semibold text-danger">Danger zone</h2>
          <p className="text-sm text-muted-foreground">
            Archiving makes the project read-only for everyone. You can restore it later.
          </p>
          <Button
            variant="destructive"
            className="self-start"
            disabled={demo}
            onClick={() => setConfirm(true)}
          >
            <Archive className="size-4" aria-hidden /> Archive project
          </Button>
          {demo ? <p className="text-xs text-muted-foreground">{DEMO_HELPER}</p> : null}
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
          void run(() => archiveProject({ projectId }), {
            success: "Project archived",
            onReconfirm: () => setReconfirm(true),
          })
        }
      />
      <ConfirmItsYouDialog
        open={reconfirm}
        onOpenChange={setReconfirm}
        text={reconfirmText("archive", name)}
        returnTo={reconfirmReturnPath(`/p/${projectId}/settings`, "archive")}
        devLogin={devLogin}
      />
    </div>
  )
}

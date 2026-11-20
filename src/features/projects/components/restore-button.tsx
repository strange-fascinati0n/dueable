"use client"

import { Button } from "@/components/ui/button"
import { useAction } from "@/components/use-action"
import { restoreProject } from "../actions"

export function RestoreProjectButton({ projectId }: { projectId: string }) {
  const { run, pending } = useAction()
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => run(() => restoreProject({ projectId }), { success: "Project restored" })}
    >
      Restore
    </Button>
  )
}

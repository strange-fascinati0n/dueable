"use client"

import { Check, Pencil } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { useAction } from "@/components/use-action"
import { markSummaryReviewed } from "../actions"

/** On an unreviewed generated summary (Leaders, writable): "Mark as reviewed" and Edit. */
export function ReviewActions({ projectId, reportId }: { projectId: string; reportId: string }) {
  const { run, pending } = useAction()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() =>
          run(() => markSummaryReviewed({ projectId, reportId }), { success: "Marked as reviewed" })
        }
      >
        <Check className="size-4" aria-hidden />
        Mark as reviewed
      </Button>
      <Button asChild size="sm" variant="outline">
        <Link href={`/p/${projectId}/reports/${reportId}?edit=1`}>
          <Pencil className="size-4" aria-hidden />
          Edit
        </Link>
      </Button>
    </div>
  )
}

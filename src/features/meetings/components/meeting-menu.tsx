"use client"

import { Ban, CopyPlus, Ellipsis, Pencil, RotateCcw } from "lucide-react"
import Link from "next/link"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { DownloadPdfButton, DownloadPdfMenuItem } from "@/components/download-pdf"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { setMeetingCancelled } from "../actions"
import { MEETING_CANCELLED, MEETING_RESTORED } from "../service"

/** Desktop: [Edit] + ⋯ (Duplicate, Cancel meeting). Phone: ⋯ (Edit, Duplicate, Cancel meeting). */
export function MeetingMenu({
  projectId,
  meetingId,
  cancelled,
}: {
  projectId: string
  meetingId: string
  cancelled: boolean
}) {
  const { run, pending } = useAction()
  const base = `/p/${projectId}/meetings`
  const editHref = `${base}/${meetingId}?edit=1`

  function cancel() {
    run(() => setMeetingCancelled({ projectId, meetingId, cancelled: true }), {
      onSuccess: () =>
        toast(MEETING_CANCELLED, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () =>
              run(() => setMeetingCancelled({ projectId, meetingId, cancelled: false })),
          },
        }),
    })
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      {!cancelled ? (
        <Button asChild variant="outline" className="hidden md:inline-flex">
          <Link href={editHref}>
            <Pencil aria-hidden /> Edit
          </Link>
        </Button>
      ) : null}
      <DownloadPdfButton className="hidden md:inline-flex" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More meeting actions" disabled={pending}>
            <Ellipsis aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {!cancelled ? (
            <DropdownMenuItem asChild className="md:hidden">
              <Link href={editHref}>
                <Pencil aria-hidden /> Edit
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DownloadPdfMenuItem className="md:hidden" />
          <DropdownMenuItem asChild>
            <Link href={`${base}/new?from=${meetingId}`}>
              <CopyPlus aria-hidden /> Duplicate
            </Link>
          </DropdownMenuItem>
          {!cancelled ? (
            <DropdownMenuItem variant="destructive" onSelect={cancel}>
              <Ban aria-hidden /> Cancel meeting
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Leader's Restore on the cancelled banner. */
export function RestoreButton({ projectId, meetingId }: { projectId: string; meetingId: string }) {
  const { run, pending } = useAction()
  return (
    <Button
      variant="outline"
      size="sm"
      className="min-h-11 md:min-h-8"
      disabled={pending}
      onClick={() =>
        run(() => setMeetingCancelled({ projectId, meetingId, cancelled: false }), {
          success: MEETING_RESTORED,
        })
      }
    >
      <RotateCcw aria-hidden /> Restore
    </Button>
  )
}

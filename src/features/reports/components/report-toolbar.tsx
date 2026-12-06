"use client"

import { Archive, Ellipsis, Pencil, Save } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { DownloadPdfButton } from "@/components/download-pdf"
import { archiveReport, restoreReport } from "../actions"
import { ARCHIVED, type ReportControls } from "../service"

/** Download PDF · Edit · ⋯ Archive (saved) or Download PDF · Save as report (unsaved). */
export function ReportToolbar({
  projectId,
  reportId,
  controls,
  saveAsHref,
}: {
  projectId: string
  reportId?: string
  controls: ReportControls
  saveAsHref?: string
}) {
  const router = useRouter()
  const { run, pending } = useAction()
  const base = `/p/${projectId}/reports`
  return (
    <>
      {controls.print ? <DownloadPdfButton /> : null}
      {controls.edit && reportId ? (
        <Button asChild variant="outline">
          <Link href={`${base}/${reportId}?edit=1`}>
            <Pencil aria-hidden /> Edit
          </Link>
        </Button>
      ) : null}
      {controls.saveAs && saveAsHref ? (
        <Button asChild>
          <Link href={saveAsHref}>
            <Save aria-hidden /> Save as report
          </Link>
        </Button>
      ) : null}
      {controls.archive && reportId ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="More report actions" disabled={pending}>
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() =>
                run(() => archiveReport({ projectId, reportId }), {
                  refresh: false,
                  onSuccess: () => {
                    router.push(base)
                    toast(ARCHIVED, {
                      duration: 5000,
                      action: {
                        label: "Undo",
                        onClick: () =>
                          run(() => restoreReport({ projectId, reportId }), {
                            refresh: false,
                            onSuccess: () => router.push(`${base}/${reportId}`),
                          }),
                      },
                    })
                  },
                })
              }
            >
              <Archive aria-hidden /> Archive report
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </>
  )
}

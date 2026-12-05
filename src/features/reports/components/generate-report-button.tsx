"use client"

import { Loader2, Sparkles } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef } from "react"
import { toast } from "sonner"
import { AiBadge } from "@/components/ai-badge"
import { Button } from "@/components/ui/button"
import { useAction } from "@/components/use-action"
import { generateProgressReport } from "@/features/copilot/actions"
import { REPORT_EXISTS } from "../service"

export const GENERATE_LABEL = "Generate progress report"
export const GENERATING = "Generating…"

/** Saves this week's report (or finds it) and opens it. Shared by the button and the command bar. */
export function useGenerateReport(projectId: string) {
  const router = useRouter()
  const { run, pending } = useAction()
  const generate = useCallback(
    () =>
      run(() => generateProgressReport({ projectId }), {
        refresh: false,
        onSuccess: (r) => {
          if (r.existed) toast(REPORT_EXISTS)
          else if (r.resting)
            toast("AI is resting until tomorrow; the report has the basic summary.")
          router.push(`/p/${projectId}/reports/${r.id}`)
        },
      }),
    [projectId, router, run],
  )
  return { generate, pending }
}

/**
 * Leaders only (the caller checks). `compact`: icon-only below `sm` with an aria-label, like New
 * task / Invite in the Home title row.
 */
export function GenerateReportButton({
  projectId,
  compact = false,
  autoStart = false,
}: {
  projectId: string
  compact?: boolean
  /** Command bar → Reports?generate=1: start once on arrival (the query is dropped first). */
  autoStart?: boolean
}) {
  const { generate, pending } = useGenerateReport(projectId)
  const started = useRef(false)
  useEffect(() => {
    if (!autoStart || started.current) return
    started.current = true
    window.history.replaceState(null, "", window.location.pathname)
    generate()
  }, [autoStart, generate])
  const Icon = pending ? Loader2 : Sparkles
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      aria-busy={pending}
      aria-label={compact ? (pending ? GENERATING : `${GENERATE_LABEL} (AI-powered)`) : undefined}
      onClick={() => generate()}
      className={compact ? "size-9 px-0 sm:w-auto sm:px-3 pointer-coarse:size-11" : undefined}
    >
      <Icon className={pending ? "size-4 animate-spin" : "size-4 text-ai"} aria-hidden />
      <span className={compact ? "hidden sm:inline" : undefined}>
        {pending ? GENERATING : GENERATE_LABEL}
      </span>
      {pending ? null : <AiBadge className={compact ? "hidden sm:inline-flex" : undefined} />}
    </Button>
  )
}

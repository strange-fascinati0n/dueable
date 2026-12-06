import { CirclePause } from "lucide-react"
import { env } from "@/env"
import { isReadOnly, READ_ONLY_BANNER } from "@/features/maintenance/service"

/** Shown at the top of every signed-in page while Read-only mode is on (env READ_ONLY=1). */
export function ReadOnlyBanner() {
  if (!isReadOnly(env)) return null
  return (
    <div
      role="status"
      className="flex items-start justify-center gap-2 border-b border-warning/40 bg-warning/12 px-4 py-2.5 text-sm font-medium text-foreground print:hidden"
    >
      <CirclePause className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span>{READ_ONLY_BANNER}</span>
    </div>
  )
}

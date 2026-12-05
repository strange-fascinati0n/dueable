import { Sparkles } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Marks an AI-powered control or card: Sparkles + "AI" pill. `basic` = AI is resting (or off) and
 * the code-only version is showing: "Basic version" in its place.
 */
export function AiBadge({ basic = false, className }: { basic?: boolean; className?: string }) {
  if (basic) {
    return (
      <span
        className={cn(
          "inline-flex h-5 shrink-0 items-center rounded-full bg-muted px-2 text-xs font-medium whitespace-nowrap text-muted-foreground",
          className,
        )}
      >
        Basic version
      </span>
    )
  }
  return (
    <span
      role="img"
      aria-label="AI-powered"
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-0.5 rounded-full bg-ai/12 px-1.5 text-xs font-semibold whitespace-nowrap text-ai",
        className,
      )}
    >
      <Sparkles className="size-3" strokeWidth={2.25} aria-hidden />
      <span aria-hidden>AI</span>
    </span>
  )
}

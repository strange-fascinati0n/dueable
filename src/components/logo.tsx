import { Check } from "lucide-react"
import { cn } from "@/lib/utils"

/** Indigo rounded square with a white check — the Dueable badge. */
export function LogoBadge({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-[#4f46e5] text-white",
        className,
      )}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </span>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoBadge />
      <span>Dueable</span>
    </span>
  )
}

"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { cn } from "@/lib/utils"
import { RANGE_LABEL, RANGES, type Range } from "../service"

/** "7 days | 30 days | All time" → ?range=7d|30d (all = no param). */
export function RangeSwitch({ value, className }: { value: Range; className?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const set = (r: Range) => {
    const next = new URLSearchParams(sp.toString())
    if (r === "all") next.delete("range")
    else next.set("range", r)
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  return (
    <div
      className={cn("inline-flex rounded-lg bg-muted p-1", className)}
      role="radiogroup"
      aria-label="Time range"
      data-print="hide"
    >
      {RANGES.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          onClick={() => set(r)}
          className={cn(
            "inline-flex h-8 flex-1 items-center justify-center rounded-md px-3 text-sm whitespace-nowrap pointer-coarse:h-10",
            value === r ? "bg-card font-medium shadow-card" : "text-muted-foreground",
          )}
        >
          {RANGE_LABEL[r]}
        </button>
      ))}
    </div>
  )
}

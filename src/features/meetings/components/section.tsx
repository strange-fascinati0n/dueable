"use client"

import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { cn } from "@/lib/utils"

/** Card section: collapsible on phones (▾), always open on desktop. */
export function MeetingSection({
  title,
  aside,
  defaultOpen = true,
  className,
  children,
}: {
  title: React.ReactNode
  aside?: React.ReactNode
  defaultOpen?: boolean
  className?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={cn("min-w-0 rounded-xl border bg-card shadow-card", className)}
    >
      <div className="flex min-h-12 items-center gap-2 px-4">
        <h2 className="flex-1 text-title">
          <CollapsibleTrigger
            data-print-keep
            className="flex min-h-11 w-full items-center gap-2 text-left md:pointer-events-none"
          >
            <span>{title}</span>
            <ChevronDown
              data-print="hide"
              className={cn(
                "size-4 text-muted-foreground transition-transform md:hidden",
                open && "rotate-180",
              )}
              aria-hidden
            />
          </CollapsibleTrigger>
        </h2>
        {aside}
      </div>
      <CollapsibleContent
        forceMount
        className="px-4 pb-4 data-[state=closed]:hidden md:data-[state=closed]:block"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

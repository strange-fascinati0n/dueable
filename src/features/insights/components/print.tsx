"use client"

import { Printer } from "lucide-react"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"

/** Open every collapsible section so nothing is cut from the printout (Print button or Ctrl+P). */
function openAllDetails() {
  document.querySelectorAll("details[data-print-open]").forEach((d) => {
    ;(d as HTMLDetailsElement).open = true
  })
}

export function PrintButton() {
  useEffect(() => {
    window.addEventListener("beforeprint", openAllDetails)
    return () => window.removeEventListener("beforeprint", openAllDetails)
  }, [])
  return (
    <Button
      type="button"
      variant="outline"
      data-print="hide"
      onClick={() => {
        openAllDetails()
        window.print()
      }}
    >
      <Printer aria-hidden /> Print
    </Button>
  )
}

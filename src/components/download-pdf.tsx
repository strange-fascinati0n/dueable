"use client"

// "Download PDF" everywhere (Home, meetings, Reports, Insights): opens the browser's own print dialog
// (no PDF library, nothing server-side) after a toast that says how to save from it on this device.
import { FileDown } from "lucide-react"
import { useEffect } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { pdfTip } from "@/lib/pdf-tip"
import { cn } from "@/lib/utils"

export const DOWNLOAD_PDF = "Download PDF"

/** Open every collapsible section so nothing is cut from the PDF (button or Ctrl+P). */
function openAllDetails() {
  document.querySelectorAll("details[data-print-open]").forEach((d) => {
    ;(d as HTMLDetailsElement).open = true
  })
}

/** Toast with the tip, then the print dialog (a beat later, so the tip shows first). */
export function downloadPdf() {
  openAllDetails()
  toast(pdfTip(navigator.userAgent, navigator.maxTouchPoints), { duration: 8000 })
  window.setTimeout(() => window.print(), 250)
}

function useOpenDetailsBeforePrint() {
  useEffect(() => {
    window.addEventListener("beforeprint", openAllDetails)
    return () => window.removeEventListener("beforeprint", openAllDetails)
  }, [])
}

/** Outline button; `compact` = icon only below sm (labelled for screen readers). */
export function DownloadPdfButton({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  useOpenDetailsBeforePrint()
  return (
    <Button
      type="button"
      variant="outline"
      data-print="hide"
      aria-label={compact ? DOWNLOAD_PDF : undefined}
      className={cn(compact && "size-9 px-0 sm:w-auto sm:px-3 pointer-coarse:size-11", className)}
      onClick={downloadPdf}
    >
      <FileDown aria-hidden />
      <span className={compact ? "hidden sm:inline" : undefined}>{DOWNLOAD_PDF}</span>
    </Button>
  )
}

/** The same action inside a "⋯" menu. */
export function DownloadPdfMenuItem({ className }: { className?: string }) {
  useOpenDetailsBeforePrint()
  return (
    <DropdownMenuItem className={className} onSelect={downloadPdf}>
      <FileDown aria-hidden /> {DOWNLOAD_PDF}
    </DropdownMenuItem>
  )
}

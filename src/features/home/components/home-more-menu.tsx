"use client"

import { Ellipsis } from "lucide-react"
import { DownloadPdfMenuItem } from "@/components/download-pdf"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** Phones: "⋯" holds Download PDF so the title row keeps three icons (desktop shows the button). */
export function HomeMoreMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="More actions"
          className="sm:hidden"
          data-print="hide"
        >
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DownloadPdfMenuItem />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

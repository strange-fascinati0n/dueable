"use client"

import { FileDown, Loader2 } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { DEMO_HELPER } from "@/features/demo/service"
import { EXPORT_CHOICE_LABELS, type ExportChoice } from "@/features/export/service"
import { useZipDownload } from "@/features/export/use-zip-download"
import { exportFileLinks, loadExportPart, startExport } from "../export-actions"

const CHOICES: ExportChoice[] = ["data", "data_and_files"]

/** Team › Settings › Export project (Leaders; archived projects too). ZIP is built in the browser. */
export function ExportCard({ projectId, demo }: { projectId: string; demo: boolean }) {
  const [choice, setChoice] = useState<ExportChoice>("data")
  const { download, progress, busy } = useZipDownload()

  return (
    <Card className="flex flex-col gap-3 p-4 shadow-card">
      <h2 className="text-lead font-semibold">Export project</h2>
      <p className="text-sm text-muted-foreground">
        A ZIP of spreadsheets (CSV) that open in Excel or Google Sheets: members with emails, tasks,
        comments, deliverables, submissions and reviews, meetings, decisions, reports and group
        chat. Peer ratings and Ask Dueable chats are never included. Up to 5 downloads a day.
      </p>
      <RadioGroup
        value={choice}
        onValueChange={(v) => setChoice(v as ExportChoice)}
        disabled={busy || demo}
        aria-label="What to export"
        className="gap-0"
      >
        {CHOICES.map((c) => (
          <Label
            key={c}
            htmlFor={`export-${c}`}
            className="flex min-h-11 cursor-pointer items-center gap-3 font-normal"
          >
            <RadioGroupItem id={`export-${c}`} value={c} className="border-muted-foreground" />
            {EXPORT_CHOICE_LABELS[c]}
          </Label>
        ))}
      </RadioGroup>
      <Button
        className="self-start"
        disabled={busy || demo}
        onClick={() =>
          void download({
            start: () => startExport({ projectId, choice }),
            loadPart: (area, offset) => loadExportPart({ projectId, area, offset }),
            links: (versionIds) => exportFileLinks({ projectId, versionIds }),
          })
        }
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <FileDown className="size-4" aria-hidden />
        )}
        Download export
      </Button>
      {progress ? (
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {progress}
        </p>
      ) : null}
      {demo ? <p className="text-xs text-muted-foreground">{DEMO_HELPER}</p> : null}
    </Card>
  )
}

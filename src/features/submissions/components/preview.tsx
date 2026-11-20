import { Download, ExternalLink, FileSpreadsheet, FileText, Presentation } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatFileSize } from "@/lib/format"
import type { VersionWithReviews } from "../queries"
import { isDriveLink, previewKind } from "../service"

function OfficeIcon({ mime }: { mime: string | null }) {
  if (mime?.includes("spreadsheet"))
    return <FileSpreadsheet className="size-8 text-success" strokeWidth={1.5} aria-hidden />
  if (mime?.includes("presentation"))
    return <Presentation className="size-8 text-warning" strokeWidth={1.5} aria-hidden />
  return <FileText className="size-8 text-primary" strokeWidth={1.5} aria-hidden />
}

function FileCard({ v, action }: { v: VersionWithReviews; action: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <OfficeIcon mime={v.mimeType} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium" title={v.fileName ?? undefined}>
          {v.fileName}
        </span>
        {v.fileSize ? (
          <span className="text-xs text-muted-foreground">{formatFileSize(v.fileSize)}</span>
        ) : null}
      </div>
      {action}
    </div>
  )
}

/** Images inline; PDF iframe on desktop only (phones open the native viewer); Office → file card. */
export function VersionPreview({ v }: { v: VersionWithReviews }) {
  const kind = previewKind(v)
  const file = `/api/files/${v.id}`
  if (kind === "link" && v.linkUrl) {
    return (
      <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
        <ExternalLink className="size-6 text-primary" strokeWidth={1.5} aria-hidden />
        <span className="min-w-0 flex-1 truncate text-sm" title={v.linkUrl}>
          {v.linkUrl}
        </span>
        <Button asChild variant="outline">
          <a href={v.linkUrl} target="_blank" rel="noopener noreferrer">
            {isDriveLink(v.linkUrl) ? "Open in Google Drive" : "Open link"}
          </a>
        </Button>
      </div>
    )
  }
  if (kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- presigned, short-lived URL behind a permission check
      <img
        src={`${file}?inline=1`}
        alt={v.fileName ?? "Submitted image"}
        className="max-h-[70vh] w-full rounded-xl border bg-muted object-contain"
      />
    )
  }
  if (kind === "pdf") {
    return (
      <>
        <iframe
          src={`${file}?inline=1`}
          title={v.fileName ?? "PDF preview"}
          className="hidden h-[70vh] w-full rounded-xl border bg-muted md:block"
        />
        <div className="md:hidden">
          <FileCard
            v={v}
            action={
              <Button asChild>
                <a href={`${file}?inline=1`} target="_blank" rel="noopener noreferrer">
                  Open PDF
                </a>
              </Button>
            }
          />
        </div>
      </>
    )
  }
  return (
    <FileCard
      v={v}
      action={
        <Button asChild variant="outline">
          <a href={file}>
            <Download className="size-4" aria-hidden /> Download
          </a>
        </Button>
      }
    />
  )
}

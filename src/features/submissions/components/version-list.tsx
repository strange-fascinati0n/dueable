import { CircleCheck, Download, ExternalLink, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatDateTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { VersionWithReviews } from "../queries"
import { previewKind } from "../service"

export function VersionList({ versions }: { versions: VersionWithReviews[] }) {
  if (versions.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Versions</h3>
      <ol className="flex flex-col gap-3">
        {versions.map((v) => {
          const kind = previewKind(v)
          return (
            <li key={v.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="tabular font-semibold">v{v.versionNumber}</span>
                <span className="text-muted-foreground">· {formatDateTime(v.submittedAt)}</span>
                {v.late ? <span className="font-medium text-danger">· Late</span> : null}
                <span className="ml-auto flex gap-1">
                  {kind === "link" && v.linkUrl ? (
                    <Button asChild size="sm" variant="ghost">
                      <a href={v.linkUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-4" aria-hidden /> Open
                      </a>
                    </Button>
                  ) : (
                    <>
                      {kind !== "office" ? (
                        <Button asChild size="sm" variant="ghost">
                          <a
                            href={`/api/files/${v.id}?inline=1`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="size-4" aria-hidden /> Open
                          </a>
                        </Button>
                      ) : null}
                      <Button asChild size="sm" variant="ghost">
                        <a href={`/api/files/${v.id}`}>
                          <Download className="size-4" aria-hidden /> Download
                        </a>
                      </Button>
                    </>
                  )}
                </span>
              </div>
              {v.fileName ? (
                <p className="truncate text-xs text-muted-foreground" title={v.fileName}>
                  {v.fileName}
                </p>
              ) : null}
              {v.note ? <p className="text-sm break-words whitespace-pre-wrap">{v.note}</p> : null}
              {v.reviews.map((r) => (
                <div
                  key={r.id}
                  className={cn(
                    "flex flex-col gap-1 rounded-md p-2 text-sm",
                    r.decision === "approved" ? "bg-success/12" : "bg-warning/12",
                  )}
                >
                  <span
                    className={cn(
                      "flex items-center gap-1.5 font-medium",
                      r.decision === "approved" ? "text-success" : "text-warning",
                    )}
                  >
                    {r.decision === "approved" ? (
                      <CircleCheck className="size-4" aria-hidden />
                    ) : (
                      <RotateCcw className="size-4" aria-hidden />
                    )}
                    {r.decision === "approved" ? "Approved" : "Needs revision"}
                    <span className="font-normal text-muted-foreground">
                      · {r.reviewerName} · {formatDateTime(r.createdAt)}
                    </span>
                  </span>
                  {r.comment ? (
                    <p className="break-words whitespace-pre-wrap">{r.comment}</p>
                  ) : null}
                </div>
              ))}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

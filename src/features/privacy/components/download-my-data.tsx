"use client"

import { Download, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { loadMyDataPart, myFileLinks, startMyData } from "@/features/account/my-data-actions"
import { DEMO_HELPER } from "@/features/demo/service"
import { useZipDownload } from "@/features/export/use-zip-download"
import { PRIVACY_TEXT } from "../service"

/** "Download my data": one ZIP built in this browser (about-you.json, CSVs, your own files). */
export function DownloadMyData({ demo }: { demo: boolean }) {
  const { download, progress, busy } = useZipDownload()
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{PRIVACY_TEXT.downloadHelp}</p>
      <Button
        className="self-start"
        disabled={busy || demo}
        onClick={() =>
          void download({
            start: async () => {
              const res = await startMyData()
              if (!res.ok) return res
              const { about, ...plan } = res.data
              return {
                ok: true as const,
                data: { ...plan, extra: { "about-you.json": JSON.stringify(about, null, 2) } },
              }
            },
            loadPart: (area, offset) => loadMyDataPart({ area, offset }),
            links: (ids) => myFileLinks({ ids }),
          })
        }
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Download className="size-4" aria-hidden />
        )}
        {PRIVACY_TEXT.download}
      </Button>
      {progress ? (
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {progress}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {demo ? DEMO_HELPER : "Up to 5 downloads a day, shared with project exports."}
      </p>
    </div>
  )
}

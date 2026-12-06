"use client"

import { useCallback, useState } from "react"
import { toast } from "sonner"
import { EXPORT_TEXT, type Row, skippedToast } from "./service"
import { buildAndSaveZip, ExportError, type ZipPlan } from "./zip-client"

type Res<T> = { ok: true; data: T } | { ok: false; error: string }

/** Start → build the ZIP in the browser → save, with progress text and toasts. */
export function useZipDownload() {
  const [progress, setProgress] = useState<string | null>(null)

  const download = useCallback(
    async <A extends string>(opts: {
      start: () => Promise<Res<ZipPlan<A>>>
      loadPart: (area: A, offset: number) => Promise<Res<{ rows: Row[]; next: number | null }>>
      links: (ids: string[]) => Promise<Res<{ id: string; url: string }[]>>
    }) => {
      setProgress("Preparing…")
      try {
        const started = await opts.start()
        if (!started.ok) {
          toast.error(started.error)
          return
        }
        const out = await buildAndSaveZip({
          plan: started.data,
          loadPart: opts.loadPart,
          links: opts.links,
          onProgress: setProgress,
        })
        toast.success(EXPORT_TEXT.ready)
        const big = skippedToast(out.tooBig)
        if (big) toast.info(big)
        if (out.failed)
          toast.info(
            `${out.failed} ${out.failed === 1 ? "file" : "files"} couldn't be downloaded; see ${EXPORT_TEXT.notIncludedFile}.`,
          )
      } catch (e) {
        toast.error(e instanceof ExportError ? e.message : EXPORT_TEXT.saveFailed)
      } finally {
        setProgress(null)
      }
    },
    [],
  )

  return { download, progress, busy: progress !== null }
}

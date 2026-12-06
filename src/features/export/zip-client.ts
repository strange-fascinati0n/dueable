"use client"

// Builds an export ZIP in the browser: data pages from server actions → CSV, files straight from
// the private store through 5-minute links → fflate → saved with a download link. Nothing large
// passes through Vercel (4.5 MB response limit).
import { type Zippable, zipSync } from "fflate"
import {
  EXPORT_TEXT,
  LINK_BATCH,
  NOT_INCLUDED_COLUMNS,
  notIncludedRows,
  progressText,
  type Row,
  SKIP_REASONS,
  type SkippedFile,
  toCsv,
} from "./service"

type Res<T> = { ok: true; data: T } | { ok: false; error: string }

export class ExportError extends Error {}

export type ZipPlan<A extends string> = {
  zipName: string
  areas: { area: A; columns: readonly string[] }[]
  files: { id: string; path: string; size: number }[]
  skipped: SkippedFile[]
  /** Extra text files (e.g. about-you.json). */
  extra?: Record<string, string>
}

const enc = new TextEncoder()
// The BOM makes Excel open accented names (ñ, é) correctly; Google Sheets ignores it.
const csvBytes = (text: string) => enc.encode(`﻿${text}`)

function unwrap<T>(r: Res<T>): T {
  if (!r.ok) throw new ExportError(r.error)
  return r.data
}

/** Returns how many files were left out for size and how many failed to download. */
export async function buildAndSaveZip<A extends string>(input: {
  plan: ZipPlan<A>
  loadPart: (area: A, offset: number) => Promise<Res<{ rows: Row[]; next: number | null }>>
  links: (ids: string[]) => Promise<Res<{ id: string; url: string }[]>>
  onProgress: (text: string) => void
}): Promise<{ tooBig: number; failed: number }> {
  const { plan, loadPart, links, onProgress } = input
  const entries: Zippable = {}
  onProgress(progressText(0, plan.files.length))

  for (const [name, text] of Object.entries(plan.extra ?? {})) entries[name] = enc.encode(text)
  for (const { area, columns } of plan.areas) {
    const rows: Row[] = []
    let offset: number | null = 0
    while (offset !== null) {
      const page: { rows: Row[]; next: number | null } = unwrap(await loadPart(area, offset))
      rows.push(...page.rows)
      offset = page.next
    }
    entries[`${area}.csv`] = csvBytes(toCsv(columns, rows))
  }

  const skipped = [...plan.skipped]
  let done = 0
  for (let i = 0; i < plan.files.length; i += LINK_BATCH) {
    const batch = plan.files.slice(i, i + LINK_BATCH)
    // Links are asked for just before fetching, so none expire mid-download.
    const urls = new Map(unwrap(await links(batch.map((f) => f.id))).map((l) => [l.id, l.url]))
    for (const f of batch) {
      const url = urls.get(f.id)
      try {
        if (!url) throw new Error("no link")
        const res = await fetch(url, { credentials: "omit", cache: "no-store" })
        if (!res.ok) throw new Error(String(res.status))
        // Uploads are already compressed (PDF, Office, images): store them as they are.
        entries[f.path] = [new Uint8Array(await res.arrayBuffer()), { level: 0 }]
      } catch {
        skipped.push({ ...f, reason: SKIP_REASONS.failed })
      }
      done++
      onProgress(progressText(done, plan.files.length))
    }
  }
  if (skipped.length) {
    entries[EXPORT_TEXT.notIncludedFile] = csvBytes(
      toCsv(NOT_INCLUDED_COLUMNS, notIncludedRows(skipped)),
    )
  }

  // Synchronous zip: fflate's async mode starts Web Workers from blob: URLs, which the page's
  // Content-Security-Policy doesn't allow. Uploads are stored (level 0), so this stays quick.
  const data = zipSync(entries, { level: 6 })
  saveBlob(new Blob([data as BlobPart], { type: "application/zip" }), plan.zipName)
  return {
    tooBig: skipped.filter((s) => s.reason !== SKIP_REASONS.failed).length,
    failed: skipped.filter((s) => s.reason === SKIP_REASONS.failed).length,
  }
}

/** Save through a download link (iPhone Safari shows its download prompt / Files). */
function saveBlob(blob: Blob, name: string) {
  try {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = name
    a.rel = "noopener"
    document.body.appendChild(a)
    a.click()
    a.remove()
    // Give the browser time to start the download before the link is released.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    throw new ExportError(EXPORT_TEXT.saveFailed)
  }
}

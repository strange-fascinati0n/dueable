"use client"

import { FileUp, Loader2, Upload, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState } from "react"
import { toast } from "sonner"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { DEMO_UPLOADS_OFF } from "@/features/demo/service"
import { formatFileSize } from "@/lib/format"
import {
  ACCEPT_ATTR,
  MAX_UPLOAD_BYTES,
  UPLOAD_TYPE_ERROR,
  validateUpload,
} from "@/lib/upload-rules"
import { cn } from "@/lib/utils"
import { requestUpload, submitFile, submitLink } from "../actions"

const UPLOAD_FAILED = "Upload failed. Check your connection and try again."

/** PUT the file to R2 with progress; resolves true on 2xx. */
function putWithProgress(
  url: string,
  file: File,
  mime: string,
  onProgress: (pct: number) => void,
  xhrRef: { current: XMLHttpRequest | null },
) {
  return new Promise<boolean>((resolve) => {
    const xhr = new XMLHttpRequest()
    xhrRef.current = xhr
    xhr.open("PUT", url)
    xhr.setRequestHeader("Content-Type", mime)
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300)
    xhr.onerror = () => resolve(false)
    xhr.onabort = () => resolve(false)
    xhr.send(file)
  })
}

export function SubmitForm({
  deliverableId,
  versionCount,
}: {
  deliverableId: string
  versionCount: number
}) {
  const router = useRouter()
  // Shared demo: link submissions only (no storage use).
  const uploadsOff = useShell().user.isDemo
  const [tab, setTab] = useState<"file" | "link">(uploadsOff ? "link" : "file")
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState("")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const xhrRef = useRef<XMLHttpRequest | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const label = versionCount > 0 ? "Submit new version" : "Submit"

  function pick(f: File | null | undefined) {
    setError(null)
    if (!f) return
    const check = validateUpload({
      fileName: f.name,
      mimeType: f.type,
      size: f.size,
      storedBytes: 0,
    })
    if (!check.ok) {
      setError(UPLOAD_TYPE_ERROR)
      setFile(null)
      return
    }
    setFile(f)
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (tab === "link") {
        const res = await submitLink({ deliverableId, url, note })
        if (!res.ok) return setError(res.error)
      } else {
        if (!file) return setError("Choose a file first.")
        const ticket = await requestUpload({
          deliverableId,
          fileName: file.name,
          mimeType: file.type,
          size: file.size,
        })
        if (!ticket.ok) return setError(ticket.error)
        setProgress(0)
        const ok = await putWithProgress(
          ticket.data.url,
          file,
          ticket.data.mimeType,
          setProgress,
          xhrRef,
        )
        setProgress(null)
        if (!ok) return setError(UPLOAD_FAILED)
        const res = await submitFile({
          deliverableId,
          key: ticket.data.key,
          fileName: file.name,
          mimeType: ticket.data.mimeType,
          note,
        })
        if (!res.ok) return setError(res.error)
      }
      toast.success("Submitted")
      setFile(null)
      setUrl("")
      setNote("")
      router.refresh()
    } finally {
      setBusy(false)
      setProgress(null)
      xhrRef.current = null
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="inline-flex self-start rounded-lg bg-muted p-1" role="tablist">
        {(["file", "link"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            disabled={t === "file" && uploadsOff}
            title={t === "file" && uploadsOff ? DEMO_UPLOADS_OFF : undefined}
            onClick={() => {
              setTab(t)
              setError(null)
            }}
            className={cn(
              "h-8 rounded-md px-3 text-sm pointer-coarse:h-10",
              tab === t ? "bg-card font-medium shadow-card" : "text-muted-foreground",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            {t === "file" ? "Upload file" : "Google Drive link"}
          </button>
        ))}
      </div>
      {uploadsOff ? <p className="text-xs text-muted-foreground">{DEMO_UPLOADS_OFF}</p> : null}

      {tab === "file" ? (
        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_ATTR}
            className="sr-only"
            aria-label="Choose file"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {/* Desktop: drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragOver(false)
              pick(e.dataTransfer.files?.[0])
            }}
            className={cn(
              "hidden flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm text-muted-foreground transition-colors md:flex",
              dragOver && "border-primary bg-primary/8",
            )}
          >
            <Upload className="size-6" strokeWidth={1.5} aria-hidden />
            <span>
              Drag a file here or{" "}
              <button
                type="button"
                className="font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => inputRef.current?.click()}
              >
                choose a file
              </button>
            </span>
            <span className="text-xs">
              PDF, Word, PowerPoint, Excel or image · up to {formatFileSize(MAX_UPLOAD_BYTES)}
            </span>
          </div>
          {/* Phone: one button */}
          <Button
            type="button"
            variant="outline"
            className="md:hidden"
            onClick={() => inputRef.current?.click()}
          >
            <FileUp className="size-4" aria-hidden /> Choose file
          </Button>
          {file ? (
            <div className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate" title={file.name}>
                {file.name}
              </span>
              <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
              {!busy ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove file"
                  onClick={() => setFile(null)}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              ) : null}
            </div>
          ) : null}
          {progress !== null ? (
            <div className="flex items-center gap-3">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="tabular text-sm">Uploading… {progress}%</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => xhrRef.current?.abort()}
              >
                Cancel
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sub-link">Link</Label>
          <Input
            id="sub-link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://drive.google.com/…"
            inputMode="url"
          />
          <p className="text-xs text-muted-foreground">
            Make sure the link is shared with your project leader and adviser.
          </p>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sub-note">
          Note <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="sub-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        className="self-start"
        disabled={busy || (tab === "file" ? !file : !url.trim())}
      >
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {label}
      </Button>
    </form>
  )
}

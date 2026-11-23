"use client"

import { Loader2, ZoomIn, ZoomOut } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import { AVATAR_MAX_BYTES } from "@/lib/upload-rules"
import { finalizeAvatar, requestAvatarUpload } from "../actions"
import { PHOTO_SIZE_PX, PHOTO_UPLOAD_ERROR } from "../service"

const VIEW = 256 // preview size in CSS px (square)
const MAX_ZOOM = 3

type Pos = { zoom: number; x: number; y: number }

/** Keep the image covering the square: offsets can't reveal an empty edge. */
function clamp(img: { width: number; height: number }, p: Pos, size: number): Pos {
  const scale = Math.max(size / img.width, size / img.height) * p.zoom
  const maxX = Math.max(0, (img.width * scale - size) / 2)
  const maxY = Math.max(0, (img.height * scale - size) / 2)
  return {
    zoom: p.zoom,
    x: Math.min(maxX, Math.max(-maxX, p.x)),
    y: Math.min(maxY, Math.max(-maxY, p.y)),
  }
}

/** Draw the image into a square canvas of `size` px; offsets are in VIEW px. */
function draw(ctx: CanvasRenderingContext2D, img: ImageBitmap, p: Pos, size: number) {
  const k = size / VIEW
  const scale = Math.max(VIEW / img.width, VIEW / img.height) * p.zoom * k
  const w = img.width * scale
  const h = img.height * scale
  ctx.clearRect(0, 0, size, size)
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, (size - w) / 2 + p.x * k, (size - h) / 2 + p.y * k, w, h)
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/** 256×256 WebP (JPEG where the browser can't encode WebP). Re-encoding drops EXIF/location. */
async function encode(img: ImageBitmap, p: Pos): Promise<Blob | null> {
  const canvas = document.createElement("canvas")
  canvas.width = PHOTO_SIZE_PX
  canvas.height = PHOTO_SIZE_PX
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  // JPEG has no transparency: paint white under transparent PNGs.
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX)
  draw(ctx, img, p, PHOTO_SIZE_PX)
  for (const q of [0.85, 0.7, 0.5]) {
    let blob = await toBlob(canvas, "image/webp", q)
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q)
    if (blob && blob.size <= AVATAR_MAX_BYTES) return blob
  }
  return null
}

export function AvatarCrop({
  file,
  onClose,
}: {
  /** The picked (already type/size-checked) file; null = closed. Remount (key) per file. */
  file: File | null
  onClose: () => void
}) {
  const mobile = useIsMobile()
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const [pos, setPos] = useState<Pos>({ zoom: 1, x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)

  // Decode the picked file (EXIF orientation applied).
  useEffect(() => {
    if (!file) return
    let cancelled = false
    let bitmap: ImageBitmap | null = null
    createImageBitmap(file, { imageOrientation: "from-image" })
      .then((b) => {
        bitmap = b
        if (cancelled) b.close()
        else setImg(b)
      })
      .catch(() => !cancelled && setError("Couldn't open that image. Try another one."))
    return () => {
      cancelled = true
      bitmap?.close()
    }
  }, [file])

  // Paint the preview (sharp on high-DPI screens).
  const paint = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !img) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const px = Math.round(VIEW * dpr)
    if (canvas.width !== px) {
      canvas.width = px
      canvas.height = px
    }
    const ctx = canvas.getContext("2d")
    if (ctx) draw(ctx, img, pos, px)
  }, [img, pos])
  useEffect(paint, [paint])

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!img || busy) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId || !img) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    drag.current = { id: d.id, x: e.clientX, y: e.clientY }
    setPos((p) => clamp(img, { ...p, x: p.x + dx, y: p.y + dy }, VIEW))
  }
  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id === e.pointerId) drag.current = null
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!img) return
    const step = e.shiftKey ? 20 : 5
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    const m = moves[e.key]
    if (!m) return
    e.preventDefault()
    setPos((p) => clamp(img, { ...p, x: p.x + m[0], y: p.y + m[1] }, VIEW))
  }
  function setZoom(zoom: number) {
    if (!img) return
    setPos((p) => clamp(img, { ...p, zoom }, VIEW))
  }

  async function save() {
    if (!img) return
    setBusy(true)
    setError(null)
    try {
      const blob = await encode(img, pos)
      if (!blob) throw new Error("encode")
      const ticket = await requestAvatarUpload({
        mimeType: blob.type as "image/webp" | "image/jpeg",
        size: blob.size,
      })
      if (!ticket.ok) throw new Error("ticket")
      const put = await fetch(ticket.data.url, {
        method: "PUT",
        headers: { "Content-Type": ticket.data.mimeType },
        body: blob,
      })
      if (!put.ok) throw new Error("put")
      const done = await finalizeAvatar({ key: ticket.data.key })
      if (!done.ok) throw new Error("finalize")
      toast.success("Profile photo updated")
      onClose()
      router.refresh()
    } catch {
      setError(PHOTO_UPLOAD_ERROR)
    } finally {
      setBusy(false)
    }
  }

  function onOpenChange(open: boolean) {
    if (!open && !busy) onClose()
  }

  const body = (
    <div className="flex flex-col items-center gap-4">
      <div
        className="relative overflow-hidden rounded-lg bg-muted"
        style={{ width: VIEW, height: VIEW }}
      >
        {img ? (
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="img"
            aria-label="Photo preview. Drag or use the arrow keys to move it."
            className="size-full cursor-grab touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
          />
        ) : !error ? (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <span className="sr-only">Opening photo…</span>
          </div>
        ) : null}
        {/* Circle guide: what shows in round avatars. */}
        {img ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgb(0_0_0/0.45)]"
          />
        ) : null}
      </div>
      <label className="flex w-full max-w-[256px] items-center gap-3">
        <ZoomOut className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="sr-only">Zoom</span>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={pos.zoom}
          disabled={!img || busy}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="h-11 w-full accent-primary"
        />
        <ZoomIn className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )

  const footer = (
    <>
      <Button variant="outline" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button onClick={save} disabled={!img || busy}>
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Uploading…
          </>
        ) : (
          "Save photo"
        )}
      </Button>
    </>
  )

  const description = "Drag to position. Use the slider to zoom."
  if (mobile) {
    return (
      <Sheet open={Boolean(file)} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="pb-safe max-h-[90dvh] overflow-y-auto rounded-t-xl">
          <SheetHeader>
            <SheetTitle>Profile photo</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {body}
            <div className="grid grid-cols-2 gap-2">{footer}</div>
          </div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Profile photo</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>{footer}</DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

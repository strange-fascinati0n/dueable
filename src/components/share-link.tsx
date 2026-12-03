"use client"

import { Copy, Share2, UserPlus } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/**
 * Phones with the Web Share API (iPhone Safari, Android Chrome) show "Share link" only;
 * desktop shows "Copy link" only. Clipboard failure → select the text + "Press Ctrl+C to copy".
 */
export function ShareLinkButton({
  url,
  title,
  compact,
}: {
  url: string
  title: string
  /** Header button only (no URL box): "Invite" from sm up, icon-only below. */
  compact?: { label: string }
}) {
  const [canShare, setCanShare] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser capability, client-only
    setCanShare(touch && typeof navigator.share === "function")
  }, [])

  async function onClick() {
    setHint(null)
    if (canShare) {
      try {
        await navigator.share({ title, url })
      } catch {
        /* user cancelled */
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Link copied")
    } catch {
      if (compact) {
        toast.error("Couldn't copy. Open Team to copy the link.")
        return
      }
      inputRef.current?.select()
      const mac = /Mac|iPhone|iPad/.test(navigator.platform)
      setHint(`Press ${mac ? "⌘C" : "Ctrl+C"} to copy`)
    }
  }

  if (compact) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={onClick}
        aria-label={canShare ? "Share invite link" : "Copy invite link"}
        className="size-9 px-0 sm:w-auto sm:px-3 pointer-coarse:size-11"
      >
        <UserPlus className="size-4" aria-hidden />
        <span className="hidden sm:inline">{compact.label}</span>
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          readOnly
          value={url}
          aria-label="Invite link"
          className="h-9 min-w-0 flex-1 rounded-md border bg-muted px-3 text-sm pointer-coarse:h-11"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button type="button" onClick={onClick}>
          {canShare ? (
            <Share2 className="size-4" aria-hidden />
          ) : (
            <Copy className="size-4" aria-hidden />
          )}
          {canShare ? "Share link" : "Copy link"}
        </Button>
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

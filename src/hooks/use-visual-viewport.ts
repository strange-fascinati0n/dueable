"use client"

import { useEffect, useState } from "react"

/**
 * Phone keyboards: the visible viewport's height and how much of the layout viewport's bottom it
 * hides (the keyboard), so inputs can stay above it. null when disabled or unsupported.
 */
export function useVisualViewport(enabled: boolean) {
  const [box, setBox] = useState<{ height: number; bottom: number } | null>(null)
  useEffect(() => {
    const vv = typeof window === "undefined" ? null : window.visualViewport
    if (!enabled || !vv) return
    const update = () =>
      setBox({
        height: vv.height,
        bottom: Math.max(0, window.innerHeight - vv.height - vv.offsetTop),
      })
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
    }
  }, [enabled])
  return enabled ? box : null
}

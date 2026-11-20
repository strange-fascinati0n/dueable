"use client"

import { useEffect, useState } from "react"

/** Progress ring that animates once on load (CSS transition; reduced motion disables it globally). */
export function ProgressRing({ value }: { value: number | null }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(value ?? 0))
    return () => cancelAnimationFrame(id)
  }, [value])
  const r = 26
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 64 64" className="size-11 shrink-0 -rotate-90 sm:size-16" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-muted" />
      {value !== null ? (
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className="stroke-primary transition-[stroke-dashoffset] duration-700 ease-out"
          strokeDasharray={c}
          strokeDashoffset={c - (c * shown) / 100}
        />
      ) : null}
    </svg>
  )
}

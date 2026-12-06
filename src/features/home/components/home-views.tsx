"use client"

// Home's Cards / Table switch (Leaders/Advisers). Both views are rendered on the server; this picks
// one. The choice is remembered per person in this browser; default Cards. Paper always gets Cards.
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

type View = "cards" | "table"
const VIEWS: { value: View; label: string }[] = [
  { value: "cards", label: "Cards" },
  { value: "table", label: "Table" },
]

export function HomeViews({
  userId,
  cards,
  table,
}: {
  userId: string
  cards: React.ReactNode
  table: React.ReactNode
}) {
  const key = `dueable:home-view:${userId}`
  const [view, setView] = useState<View>("cards")
  useEffect(() => {
    try {
      // Reading the saved choice after hydration (the server can't see localStorage).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(key) === "table") setView("table")
    } catch {
      // Storage blocked (private mode): stay on Cards.
    }
  }, [key])
  const choose = (v: View) => {
    setView(v)
    try {
      localStorage.setItem(key, v)
    } catch {
      // Not remembered; the switch still works.
    }
  }
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div
        className="inline-flex self-start rounded-lg bg-muted p-1"
        role="radiogroup"
        aria-label="Home view"
        data-print="hide"
      >
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            role="radio"
            aria-checked={view === v.value}
            onClick={() => choose(v.value)}
            className={cn(
              "inline-flex h-8 items-center justify-center rounded-md px-4 text-sm whitespace-nowrap pointer-coarse:h-10",
              view === v.value ? "bg-card font-medium shadow-card" : "text-muted-foreground",
            )}
          >
            {v.label}
          </button>
        ))}
      </div>
      {/* A class, not the hidden attribute: print CSS must be able to bring the cards back. */}
      <div data-home-view="cards" className={view === "cards" ? undefined : "hidden"}>
        {cards}
      </div>
      <div data-home-view="table" className={view === "table" ? undefined : "hidden"}>
        {table}
      </div>
    </div>
  )
}

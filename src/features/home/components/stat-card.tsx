import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  type LucideIcon,
  Minus,
} from "lucide-react"
import Link from "next/link"
import { StatusPill, type Tone } from "@/components/status-pill"
import { Card } from "@/components/ui/card"
import type { Chip, ChipIcon, ChipTone, Stat } from "../dashboard"

const CHIP_ICON: Record<ChipIcon, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  same: Minus,
  info: Info,
  alert: AlertTriangle,
}
const CHIP_TONE: Record<ChipTone, Tone> = { success: "success", danger: "danger", muted: "neutral" }

/** Icon + text (never colour alone); the spoken form says the direction in words. */
export function ChipView({ chip }: { chip: Chip }) {
  return (
    <>
      <StatusPill
        tone={CHIP_TONE[chip.tone]}
        icon={CHIP_ICON[chip.icon]}
        title={chip.text}
        className="h-auto min-h-6 max-w-full shrink items-start rounded-lg py-1 leading-snug whitespace-normal [&>span]:whitespace-normal [&>svg]:mt-px"
      >
        <span aria-hidden>{chip.text}</span>
      </StatusPill>
      <span className="sr-only">{chip.aria}</span>
    </>
  )
}

/** Whole card is one link to its area (≥44 px, visible focus ring). */
export function StatCard({
  icon: Icon,
  label,
  stat,
  href,
}: {
  icon: LucideIcon
  label: string
  stat: Stat
  href: string
}) {
  return (
    <Link
      href={href}
      aria-label={`${label}: ${stat.value} (${stat.period}). ${stat.chip.aria}.`}
      className="group block min-w-0 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Card className="h-full min-h-36 gap-2 p-3 shadow-card transition-colors group-hover:bg-muted/40 sm:p-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-5" strokeWidth={1.75} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm leading-snug font-medium break-words">{label}</span>
            <span className="text-xs leading-snug text-muted-foreground">{stat.period}</span>
          </span>
        </div>
        <span className="tabular mt-auto text-[26px] leading-tight font-semibold sm:text-display">
          {stat.value}
        </span>
        <span className="flex min-w-0">
          <ChipView chip={stat.chip} />
        </span>
      </Card>
    </Link>
  )
}

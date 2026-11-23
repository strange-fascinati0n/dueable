import {
  Ban,
  Circle,
  CircleCheck,
  CircleMinus,
  CircleX,
  Clock,
  MapPin,
  Video,
  type LucideIcon,
} from "lucide-react"
import { StatusPill, type Tone } from "@/components/status-pill"
import { cn } from "@/lib/utils"
import { type MeetingPhase, ONLINE, STATUS_LABEL, type ShownStatus } from "../service"

const STATUS_STYLE: Record<ShownStatus, { tone: Tone; icon: LucideIcon }> = {
  present: { tone: "success", icon: CircleCheck },
  late: { tone: "warning", icon: Clock },
  excused: { tone: "neutral", icon: CircleMinus },
  absent: { tone: "danger", icon: CircleX },
  pending: { tone: "neutral", icon: Circle },
}

/** Present / Late / Excused / Absent / Not checked in — icon + text. */
export function AttendancePill({ status }: { status: ShownStatus }) {
  const s = STATUS_STYLE[status]
  return (
    <StatusPill tone={s.tone} icon={s.icon}>
      {STATUS_LABEL[status]}
    </StatusPill>
  )
}

/** "Happening now" (live dot + text) or "Cancelled"; nothing for upcoming/past. */
export function PhasePill({ phase }: { phase: MeetingPhase }) {
  if (phase === "now") {
    return (
      <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-success/12 px-2 text-xs font-medium whitespace-nowrap text-success">
        <span className="relative flex size-2" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-success" />
        </span>
        Happening now
      </span>
    )
  }
  if (phase === "cancelled") {
    return (
      <StatusPill tone="danger" icon={Ban}>
        Cancelled
      </StatusPill>
    )
  }
  return null
}

/** Pin + location, and/or video + "Online". */
export function PlaceLine({
  location,
  online,
  className,
}: {
  location: string | null
  online: boolean
  className?: string
}) {
  if (!location && !online) return null
  return (
    <span className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {location ? (
        <span className="inline-flex min-w-0 items-center gap-1">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="break-words">{location}</span>
        </span>
      ) : null}
      {online ? (
        <span className="inline-flex items-center gap-1">
          <Video className="size-3.5 shrink-0" aria-hidden />
          {ONLINE}
        </span>
      ) : null}
    </span>
  )
}

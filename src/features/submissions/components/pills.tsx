import {
  AlarmClock,
  CircleCheck,
  CircleDashed,
  Clock,
  Lock,
  RotateCcw,
  Send,
  TriangleAlert,
} from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { type DueBadge, type PersonStatus, statusLabelFor } from "../service"

const UI = {
  not_submitted: { tone: "neutral", icon: CircleDashed },
  overdue: { tone: "danger", icon: TriangleAlert },
  submitted: { tone: "accent", icon: Send },
  needs_revision: { tone: "warning", icon: RotateCcw },
  approved: { tone: "success", icon: CircleCheck },
} as const

export function PersonStatusPill({
  status,
  mine = false,
}: {
  status: PersonStatus
  mine?: boolean
}) {
  const u = UI[status]
  return (
    <StatusPill tone={u.tone} icon={u.icon}>
      {statusLabelFor(status, mine)}
    </StatusPill>
  )
}

export function LatePill() {
  return (
    <StatusPill tone="danger" icon={Clock}>
      Late
    </StatusPill>
  )
}

export function DueBadgePill({ badge }: { badge: DueBadge }) {
  if (badge === "due_soon")
    return (
      <StatusPill tone="warning" icon={AlarmClock}>
        Due soon
      </StatusPill>
    )
  if (badge === "closed")
    return (
      <StatusPill tone="neutral" icon={Lock}>
        Closed
      </StatusPill>
    )
  return null
}

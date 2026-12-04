import {
  CircleCheck,
  CircleDashed,
  CircleOff,
  TriangleAlert,
  UserX,
  Users,
  type LucideIcon,
} from "lucide-react"
import { StatusPill, type Tone } from "@/components/status-pill"
import { type ProposalState, type RowChip, STATE_LABEL } from "../proposals"

const STATE_STYLE: Record<ProposalState, { tone: Tone; icon: LucideIcon }> = {
  open: { tone: "accent", icon: CircleDashed },
  official: { tone: "success", icon: CircleCheck },
  expired: { tone: "neutral", icon: CircleDashed },
  withdrawn: { tone: "neutral", icon: CircleOff },
}

/** "Proposed" / "Made official" / "Not scheduled" / "Withdrawn" — icon + text. */
export function ProposalStatePill({ state }: { state: ProposalState }) {
  const s = STATE_STYLE[state]
  return (
    <StatusPill tone={s.tone} icon={s.icon}>
      {STATE_LABEL[state]}
    </StatusPill>
  )
}

const CHIP_STYLE: Record<RowChip["kind"], { tone: Tone; icon: LucideIcon }> = {
  needed: { tone: "warning", icon: TriangleAlert },
  answered: { tone: "success", icon: CircleCheck },
  count: { tone: "neutral", icon: Users },
  notScheduled: { tone: "neutral", icon: CircleDashed },
}

/** Row chip on a proposal in the Meetings list. */
export function ProposalChip({ chip }: { chip: RowChip }) {
  const s = CHIP_STYLE[chip.kind]
  return (
    <StatusPill tone={s.tone} icon={s.icon}>
      {chip.text}
    </StatusPill>
  )
}

/** "1 can't attend" (Leaders) / "You can't attend" (the Member who sent it). */
export function NoticeChip({ text }: { text: string }) {
  return (
    <StatusPill tone="warning" icon={UserX}>
      {text}
    </StatusPill>
  )
}

import { Archive, Crown, GraduationCap, User } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import type { MemberRole } from "@/server/db/schema"

const ROLE = {
  leader: { label: "Leader", tone: "accent", icon: Crown },
  member: { label: "Member", tone: "neutral", icon: User },
  adviser: { label: "Adviser", tone: "success", icon: GraduationCap },
} as const

export function RolePill({ role, className }: { role: MemberRole; className?: string }) {
  const r = ROLE[role]
  return (
    <StatusPill tone={r.tone} icon={r.icon} className={className}>
      {r.label}
    </StatusPill>
  )
}

export function ArchivedPill() {
  return (
    <StatusPill tone="neutral" icon={Archive}>
      Archived
    </StatusPill>
  )
}

import { AlertTriangle, Clock, ShieldCheck } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import type { TagLevel } from "../warnings"

/** "High risk" / "Medium risk" / "Low risk": icon + text, never colour alone. */
export function RiskLevelPill({
  level,
  short = false,
  className,
}: {
  level: TagLevel
  /** "High" instead of "High risk" (after a "Risk" label). */
  short?: boolean
  className?: string
}) {
  const word = level === "high" ? "High" : level === "medium" ? "Medium" : "Low"
  const tone = level === "high" ? "danger" : level === "medium" ? "warning" : "neutral"
  const icon = level === "high" ? AlertTriangle : level === "medium" ? Clock : ShieldCheck
  return (
    <StatusPill tone={tone} icon={icon} className={className}>
      {short ? word : `${word} risk`}
    </StatusPill>
  )
}

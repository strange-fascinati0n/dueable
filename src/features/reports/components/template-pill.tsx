import { HandCoins, GraduationCap } from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import { TEMPLATE_CHOICE, type ReportTemplate } from "../service"

export function TemplatePill({ template }: { template: ReportTemplate }) {
  return (
    <StatusPill tone="neutral" icon={template === "funder" ? HandCoins : GraduationCap}>
      {TEMPLATE_CHOICE[template].label}
    </StatusPill>
  )
}

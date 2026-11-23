import Link from "next/link"
import { cn } from "@/lib/utils"
import type { ProjectRole } from "@/server/permissions"
import { type Area, AREA_LABEL, areaTabs, phoneTab, type Tab, type TabKey } from "./nav-model"

function TabBar({
  label,
  tabs,
  active,
  className,
}: {
  label: string
  tabs: Tab[]
  active: TabKey | null
  className?: string
}) {
  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <ul className="flex min-w-max gap-1 border-b">
        {tabs.map((t) => {
          const current = t.key === active
          return (
            <li key={t.key}>
              <Link
                href={t.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground md:min-h-10",
                  current && "border-primary text-foreground",
                )}
              >
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

/**
 * One title per area (Work, Calendar, Insights, Team) with its tab bar of links. The tab's own
 * buttons sit on the right of the title. No hooks: usable from server pages and client views.
 */
export function AreaHeader({
  projectId,
  area,
  role,
  active,
  actions,
  keep,
}: {
  projectId: string
  area: Area
  role: ProjectRole
  active: TabKey | null
  actions?: React.ReactNode
  /** Calendar: query string carried between Month/Week/Timeline (date, filters). */
  keep?: string
}) {
  const tabs = areaTabs(projectId, area, role, { keep })
  const phone = area === "calendar" ? areaTabs(projectId, area, role, { keep, phone: true }) : null
  const label = `${AREA_LABEL[area]} sections`
  return (
    <div className="flex flex-col gap-3" data-print="hide">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-display">{AREA_LABEL[area]}</h1>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {phone ? (
        <>
          <TabBar label={label} tabs={tabs} active={active} className="hidden md:block" />
          <TabBar label={label} tabs={phone} active={phoneTab(active)} className="md:hidden" />
        </>
      ) : tabs.length ? (
        <TabBar label={label} tabs={tabs} active={active} />
      ) : null}
    </div>
  )
}

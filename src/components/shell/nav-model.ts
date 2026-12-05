// Pure navigation model: five project areas (plus Home), their tabs per role, and which area/tab a
// URL belongs to. Routes never change; areas are a grouping on top of them.
import { can, type ProjectRole } from "@/server/permissions"

export type Area = "home" | "work" | "calendar" | "chat" | "insights" | "team" | "ask"
export type TabKey =
  | "activityLog"
  | "tasks"
  | "deliverables"
  | "month"
  | "week"
  | "agenda"
  | "timeline"
  | "meetings"
  | "decisions"
  | "contribution"
  | "peer"
  | "reports"
  | "members"
  | "settings"

export type Tab = { key: TabKey; label: string; href: string }

export const AREA_LABEL: Record<Area, string> = {
  home: "Home",
  work: "Work",
  calendar: "Calendar",
  chat: "Chat",
  insights: "Insights",
  team: "Team",
  ask: "Ask AI",
}

/** Desktop sidebar: the same six for every role (each area shows what the role may see). */
export const SIDEBAR_AREAS: readonly Area[] = [
  "home",
  "work",
  "calendar",
  "chat",
  "insights",
  "team",
]
/** Phone bar before "More". */
export const PHONE_BAR_AREAS: readonly Area[] = ["home", "work", "chat"]
/** Top rows of the phone "More" sheet. */
export const MORE_AREAS: readonly Area[] = ["calendar", "insights", "team"]

/** Sidebar areas: the six, plus "Ask AI" after Team when the assistant is configured. */
export function sidebarAreas(assistant: boolean): readonly Area[] {
  return assistant ? [...SIDEBAR_AREAS, "ask"] : SIDEBAR_AREAS
}

/** "More" sheet rows: plus "Ask AI" after Team when the assistant is configured. */
export function moreAreas(assistant: boolean): readonly Area[] {
  return assistant ? [...MORE_AREAS, "ask"] : MORE_AREAS
}

const AREA_PATH: Record<Area, string> = {
  home: "",
  work: "/tasks",
  calendar: "/calendar",
  chat: "/chat",
  insights: "/insights",
  team: "/members",
  ask: "/ask",
}

export function areaHref(projectId: string, area: Area): string {
  return `/p/${projectId}${AREA_PATH[area]}`
}

/**
 * An area's tabs for a role. Fewer than two tabs → [] (no tab bar). `keep` is a query string carried
 * over between the calendar views (date and filters). `phone` gives the phone calendar list.
 */
export function areaTabs(
  projectId: string,
  area: Area,
  role: ProjectRole,
  opts: { phone?: boolean; keep?: string } = {},
): Tab[] {
  const base = `/p/${projectId}`
  const keep = opts.keep ? opts.keep.replace(/^[?&]/, "") : ""
  const cal = (view: string | null) => {
    const q = [view ? `view=${view}` : "", keep].filter(Boolean).join("&")
    return `${base}/calendar${q ? `?${q}` : ""}`
  }
  let tabs: Tab[] = []
  switch (area) {
    case "work":
      tabs = [
        { key: "tasks", label: "Tasks", href: `${base}/tasks` },
        { key: "deliverables", label: "Deliverables", href: `${base}/submissions` },
      ]
      break
    case "calendar":
      tabs = opts.phone
        ? [
            { key: "agenda", label: "Agenda", href: cal(null) },
            { key: "timeline", label: "Timeline", href: cal("timeline") },
            { key: "meetings", label: "Meetings", href: `${base}/meetings` },
            { key: "decisions", label: "Decisions", href: `${base}/meetings/decisions` },
          ]
        : [
            { key: "month", label: "Month", href: cal(null) },
            { key: "week", label: "Week", href: cal("week") },
            { key: "timeline", label: "Timeline", href: cal("timeline") },
            { key: "meetings", label: "Meetings", href: `${base}/meetings` },
            { key: "decisions", label: "Decisions", href: `${base}/meetings/decisions` },
          ]
      break
    case "insights":
      tabs = [
        {
          key: "contribution",
          label: role === "member" ? "Your contribution" : "Contribution",
          href: `${base}/insights`,
        },
        { key: "peer", label: "Peer evaluation", href: `${base}/insights?tab=peer` },
      ]
      if (can(role, "report.view")) {
        tabs.push({ key: "reports", label: "Reports", href: `${base}/reports` })
      }
      break
    case "team":
      tabs = [{ key: "members", label: "Members", href: `${base}/members` }]
      if (can(role, "project.edit")) {
        tabs.push({ key: "settings", label: "Settings", href: `${base}/settings` })
      }
      if (can(role, "project.activityLog")) {
        tabs.push({ key: "activityLog", label: "Activity log", href: `${base}/activity-log` })
      }
      break
    default:
      tabs = []
  }
  return tabs.length > 1 ? tabs : []
}

type Search = { get(name: string): string | null } | Record<string, string | string[] | undefined>

function param(search: Search | undefined, name: string): string | null {
  if (!search) return null
  if (typeof (search as { get?: unknown }).get === "function") {
    return (search as { get(name: string): string | null }).get(name)
  }
  const v = (search as Record<string, string | string[] | undefined>)[name]
  return typeof v === "string" ? v : null
}

/** Which area and tab a project URL belongs to (detail pages: their area, no tab). */
export function locate(pathname: string, search?: Search): { area: Area; tab: TabKey | null } {
  const m = /^\/p\/[^/]+(\/[^/?#]+)?(\/[^?#]*)?/.exec(pathname)
  const section = m?.[1]?.slice(1) ?? ""
  const deeper = Boolean(m?.[2] && m[2] !== "/")
  switch (section) {
    case "":
      return { area: "home", tab: null }
    case "tasks":
      return { area: "work", tab: "tasks" }
    case "submissions":
      return { area: "work", tab: deeper ? null : "deliverables" }
    case "calendar": {
      const view = param(search, "view")
      return {
        area: "calendar",
        tab: view === "timeline" ? "timeline" : view === "week" ? "week" : "month",
      }
    }
    case "meetings":
      if (m?.[2] === "/decisions") return { area: "calendar", tab: "decisions" }
      return { area: "calendar", tab: deeper ? null : "meetings" }
    case "chat":
      return { area: "chat", tab: null }
    case "insights": {
      if (deeper) return { area: "insights", tab: null }
      const peer = param(search, "tab") === "peer" || param(search, "new") === "round"
      return { area: "insights", tab: peer ? "peer" : "contribution" }
    }
    case "reports":
      return { area: "insights", tab: deeper ? null : "reports" }
    case "members":
      return { area: "team", tab: "members" }
    case "settings":
      return { area: "team", tab: "settings" }
    case "activity-log":
      return { area: "team", tab: "activityLog" }
    case "ask":
      return { area: "ask", tab: null }
    default:
      return { area: "home", tab: null }
  }
}

/** The phone calendar shows Month and Week as one "Agenda". */
export function phoneTab(tab: TabKey | null): TabKey | null {
  return tab === "month" || tab === "week" ? "agenda" : tab
}

/** The deliverable the phone "Submit" row opens: the soonest one the viewer still has to act on. */
export function nextToSubmit(
  items: { id: string; dueAt: Date; assignedToMe: boolean; myStatus: string | null }[],
): string | null {
  const open = items
    .filter(
      (d) =>
        d.assignedToMe &&
        (d.myStatus === null ||
          d.myStatus === "not_submitted" ||
          d.myStatus === "overdue" ||
          d.myStatus === "needs_revision"),
    )
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
  return open[0]?.id ?? null
}

/** Old names that still find an area or tab in the command bar. */
const KEYWORDS: Partial<Record<Area | TabKey, string[]>> = {
  work: ["Tasks", "Board"],
  deliverables: ["Submissions", "Submit"],
  calendar: ["Month", "Agenda", "Schedule"],
  timeline: ["Phases", "Milestones"],
  meetings: ["Meetings"],
  decisions: ["Decisions", "Decided", "Agreed", "Minutes"],
  insights: ["Contribution", "Progress"],
  peer: ["Rate", "Peer review"],
  reports: ["Report"],
  team: ["Members", "People", "Invite"],
  settings: ["Settings", "Rename", "Archive"],
  activityLog: ["Log", "Audit", "Security", "History"],
  ask: ["Ask Dueable", "AI", "Assistant", "Chatbot"],
}

/**
 * Command bar "Go to": each area, then its other tabs as "Area › Tab" (the first tab is the area
 * itself, and Week is one click from Month, so neither repeats).
 */
export function goToItems(
  projectId: string,
  role: ProjectRole,
  opts: { assistant?: boolean } = {},
): { area: Area; label: string; href: string; keywords: string[] }[] {
  const out: { area: Area; label: string; href: string; keywords: string[] }[] = []
  for (const area of sidebarAreas(Boolean(opts.assistant))) {
    out.push({
      area,
      label: AREA_LABEL[area],
      href: areaHref(projectId, area),
      keywords: KEYWORDS[area] ?? [],
    })
    for (const tab of areaTabs(projectId, area, role).slice(1)) {
      if (tab.key === "week") continue
      out.push({
        area,
        label: `${AREA_LABEL[area]} › ${tab.label}`,
        href: tab.href,
        keywords: KEYWORDS[tab.key] ?? [],
      })
    }
  }
  return out
}

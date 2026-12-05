import { describe, expect, it } from "vitest"
import {
  areaHref,
  areaTabs,
  goToItems,
  moreAreas,
  sidebarAreas,
  locate,
  MORE_AREAS,
  nextToSubmit,
  PHONE_BAR_AREAS,
  phoneTab,
  SIDEBAR_AREAS,
} from "./nav-model"

const P = "p1"
const keys = (tabs: { key: string }[]) => tabs.map((t) => t.key)
const labels = (tabs: { label: string }[]) => tabs.map((t) => t.label)

describe("areas", () => {
  it("six sidebar areas, phone bar Home · Work · Chat, More: Calendar, Insights, Team", () => {
    expect(SIDEBAR_AREAS).toEqual(["home", "work", "calendar", "chat", "insights", "team"])
    expect(PHONE_BAR_AREAS).toEqual(["home", "work", "chat"])
    expect(MORE_AREAS).toEqual(["calendar", "insights", "team"])
  })
})

describe("tabs per role", () => {
  it("Work: Tasks · Deliverables for everyone", () => {
    for (const r of ["leader", "member", "adviser"] as const) {
      expect(labels(areaTabs(P, "work", r))).toEqual(["Tasks", "Deliverables"])
    }
  })
  it("Calendar: desktop and phone lists; filters carried over", () => {
    expect(labels(areaTabs(P, "calendar", "member"))).toEqual([
      "Month",
      "Week",
      "Timeline",
      "Meetings",
      "Decisions",
    ])
    expect(labels(areaTabs(P, "calendar", "member", { phone: true }))).toEqual([
      "Agenda",
      "Timeline",
      "Meetings",
      "Decisions",
    ])
    const tabs = areaTabs(P, "calendar", "leader", { keep: "date=2026-11-23&who=me" })
    expect(tabs.map((t) => t.href)).toEqual([
      "/p/p1/calendar?date=2026-11-23&who=me",
      "/p/p1/calendar?view=week&date=2026-11-23&who=me",
      "/p/p1/calendar?view=timeline&date=2026-11-23&who=me",
      "/p/p1/meetings",
      "/p/p1/meetings/decisions",
    ])
  })
  it("Insights: Reports for Leaders/Advisers; Members get 'Your contribution'", () => {
    expect(labels(areaTabs(P, "insights", "leader"))).toEqual([
      "Contribution",
      "Peer evaluation",
      "Reports",
    ])
    expect(labels(areaTabs(P, "insights", "adviser"))).toEqual([
      "Contribution",
      "Peer evaluation",
      "Reports",
    ])
    expect(labels(areaTabs(P, "insights", "member"))).toEqual([
      "Your contribution",
      "Peer evaluation",
    ])
    expect(areaTabs(P, "insights", "member")[1].href).toBe("/p/p1/insights?tab=peer")
  })
  it("Team: Members · Settings · Activity log for Leaders; no tab bar for others", () => {
    expect(keys(areaTabs(P, "team", "leader"))).toEqual(["members", "settings", "activityLog"])
    expect(areaTabs(P, "team", "leader")[2].href).toBe("/p/p1/activity-log")
    expect(locate("/p/p1/activity-log")).toEqual({ area: "team", tab: "activityLog" })
    expect(areaTabs(P, "team", "member")).toEqual([])
    expect(areaTabs(P, "team", "adviser")).toEqual([])
  })
  it("Home and Chat have no tabs", () => {
    expect(areaTabs(P, "home", "leader")).toEqual([])
    expect(areaTabs(P, "chat", "leader")).toEqual([])
  })
})

describe("route → area/tab", () => {
  const cases: [string, string, { area: string; tab: string | null }][] = [
    ["/p/p1", "", { area: "home", tab: null }],
    ["/p/p1/tasks", "?task=6", { area: "work", tab: "tasks" }],
    ["/p/p1/submissions", "?archived=1", { area: "work", tab: "deliverables" }],
    ["/p/p1/submissions/d2", "?person=u", { area: "work", tab: null }],
    ["/p/p1/calendar", "", { area: "calendar", tab: "month" }],
    ["/p/p1/calendar", "?view=week", { area: "calendar", tab: "week" }],
    ["/p/p1/calendar", "?view=timeline&new=phase", { area: "calendar", tab: "timeline" }],
    ["/p/p1/meetings", "", { area: "calendar", tab: "meetings" }],
    ["/p/p1/meetings/new", "", { area: "calendar", tab: null }],
    ["/p/p1/meetings/m1", "", { area: "calendar", tab: null }],
    ["/p/p1/meetings/decisions", "", { area: "calendar", tab: "decisions" }],
    ["/p/p1/chat", "?m=x", { area: "chat", tab: null }],
    ["/p/p1/insights", "?range=7d", { area: "insights", tab: "contribution" }],
    ["/p/p1/insights", "?tab=peer", { area: "insights", tab: "peer" }],
    ["/p/p1/insights", "?new=round", { area: "insights", tab: "peer" }],
    ["/p/p1/insights/rate", "", { area: "insights", tab: null }],
    ["/p/p1/reports", "", { area: "insights", tab: "reports" }],
    ["/p/p1/reports/new", "", { area: "insights", tab: null }],
    ["/p/p1/reports/r1", "", { area: "insights", tab: null }],
    ["/p/p1/reports/view", "?from=x", { area: "insights", tab: null }],
    ["/p/p1/members", "", { area: "team", tab: "members" }],
    ["/p/p1/settings", "", { area: "team", tab: "settings" }],
  ]
  for (const [path, q, want] of cases) {
    it(`${path}${q}`, () => {
      expect(locate(path, new URLSearchParams(q))).toEqual(want)
    })
  }
  it("accepts page searchParams objects too", () => {
    expect(locate("/p/p1/insights", { tab: "peer" })).toEqual({ area: "insights", tab: "peer" })
  })
  it("phone calendar folds Month and Week into Agenda", () => {
    expect(phoneTab("month")).toBe("agenda")
    expect(phoneTab("week")).toBe("agenda")
    expect(phoneTab("timeline")).toBe("timeline")
  })
})

describe("Submit row", () => {
  const d = (id: string, day: number, myStatus: string | null, assignedToMe = true) => ({
    id,
    dueAt: new Date(Date.UTC(2026, 10, day)),
    assignedToMe,
    myStatus,
  })
  it("soonest deliverable still to act on; none → null", () => {
    expect(
      nextToSubmit([
        d("a", 30, "not_submitted"),
        d("b", 25, "submitted"),
        d("c", 28, "needs_revision"),
        d("e", 20, "approved"),
        d("f", 10, "not_submitted", false),
      ]),
    ).toBe("c")
    expect(nextToSubmit([d("b", 25, "submitted")])).toBeNull()
  })
})

describe("command bar Go to", () => {
  it("areas and their other tabs per role; old names still match", () => {
    expect(goToItems(P, "leader").map((i) => i.label)).toEqual([
      "Home",
      "Work",
      "Work › Deliverables",
      "Calendar",
      "Calendar › Timeline",
      "Calendar › Meetings",
      "Calendar › Decisions",
      "Chat",
      "Insights",
      "Insights › Peer evaluation",
      "Insights › Reports",
      "Team",
      "Team › Settings",
      "Team › Activity log",
    ])
    const log = goToItems(P, "leader").find((i) => i.label === "Team › Activity log")
    expect(log?.keywords).toEqual(expect.arrayContaining(["Log", "Audit", "Security"]))
    const member = goToItems(P, "member").map((i) => i.label)
    expect(member).not.toContain("Insights › Reports")
    expect(member).not.toContain("Team › Settings")
    expect(member).not.toContain("Team › Activity log")
    expect(goToItems(P, "adviser").map((i) => i.label)).not.toContain("Team › Activity log")
    const deliverables = goToItems(P, "member").find((i) => i.label === "Work › Deliverables")
    expect(deliverables?.keywords).toContain("Submissions")
    expect(deliverables?.href).toBe("/p/p1/submissions")
  })
})

describe("Ask AI area", () => {
  it("sidebar and More get Ask AI after Team only when the assistant is configured", () => {
    expect(sidebarAreas(true)).toEqual([
      "home",
      "work",
      "calendar",
      "chat",
      "insights",
      "team",
      "ask",
    ])
    expect(sidebarAreas(false)).not.toContain("ask")
    expect(moreAreas(true)).toEqual(["calendar", "insights", "team", "ask"])
    expect(moreAreas(false)).toEqual(["calendar", "insights", "team"])
  })
  it("/ask is its own area with no tabs", () => {
    expect(locate("/p/p1/ask")).toEqual({ area: "ask", tab: null })
    expect(areaHref("p1", "ask")).toBe("/p/p1/ask")
    expect(areaTabs("p1", "ask", "member")).toEqual([])
  })
  it("command bar: Ask AI go-to item only with the assistant on", () => {
    const on = goToItems(P, "member", { assistant: true })
    const ask = on.find((i) => i.label === "Ask AI")
    expect(ask?.href).toBe("/p/p1/ask")
    expect(ask?.keywords).toEqual(expect.arrayContaining(["Ask Dueable", "AI"]))
    expect(on.at(-1)?.label).toBe("Ask AI")
    expect(goToItems(P, "member").map((i) => i.label)).not.toContain("Ask AI")
  })
})

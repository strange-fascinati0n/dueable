import { describe, expect, it } from "vitest"
import { ACTIONS } from "@/server/permissions"
import {
  DEMO_BLOCKED_ACTIONS,
  DEMO_CLOSED,
  DEMO_OFF,
  DEMO_SESSION_MS,
  demoRefusal,
  needsReset,
  noticeText,
  sessionState,
} from "./service"

const demo = { isDemo: true }
const normal = { isDemo: false }

describe("demo guard", () => {
  it("refuses each blocked op for demo users and allows it for normal users", () => {
    const ops = [
      "project.create",
      "project.join",
      "upload",
      "account.delete",
      "admin",
      "google.connect",
      "account.export",
      "account.privacy",
      ...DEMO_BLOCKED_ACTIONS,
    ] as const
    for (const op of ops) {
      expect(demoRefusal(demo, op)).toBe(DEMO_OFF)
      expect(demoRefusal(normal, op)).toBeNull()
    }
  })
  it("lets the demo Leader do everyday project work", () => {
    for (const a of [
      "task.create",
      "task.editAny",
      "task.comment",
      "deliverable.create",
      "submission.review",
      "submission.submitOwn",
      "timeline.edit",
      "peerReview.rate",
      "member.changeRole",
      "meeting.manage",
      "meeting.checkIn",
    ] as const) {
      expect(demoRefusal(demo, a)).toBeNull()
    }
  })
  it("only blocks a small set of project actions", () => {
    expect(ACTIONS.filter((a) => DEMO_BLOCKED_ACTIONS.has(a))).toEqual([
      "project.edit",
      "project.archive",
      "project.leave",
      "member.invite",
      "member.remove",
      "project.export",
    ])
  })
})

describe("reset-needed helper at the Manila midnight boundary", () => {
  it("same Manila day → no reset; next Manila day → reset", () => {
    // 2026-11-22 23:59 Manila = 15:59 UTC
    expect(needsReset("2026-11-22", new Date("2026-11-22T15:59:00Z"))).toBe(false)
    // 2026-11-23 00:00 Manila = 16:00 UTC
    expect(needsReset("2026-11-22", new Date("2026-11-22T16:00:00Z"))).toBe(true)
    expect(needsReset(null, new Date())).toBe(true)
  })
})

describe("session state", () => {
  const now = new Date("2026-11-22T10:00:00Z")
  const at = (ms: number) => ({ createdAt: new Date(now.getTime() - ms) })
  it("deleted accounts are signed out", () => {
    expect(sessionState({ deletedAt: now }, at(0), true, now)).toBe("deleted")
  })
  it("demo is closed when the switch is off", () => {
    expect(sessionState(demo, at(0), false, now)).toBe("demo_closed")
  })
  it("demo session ends after 2 hours", () => {
    expect(sessionState(demo, at(DEMO_SESSION_MS - 1000), true, now)).toBe("ok")
    expect(sessionState(demo, at(DEMO_SESSION_MS), true, now)).toBe("demo_expired")
  })
  it("normal users are unaffected by the demo switch or session age", () => {
    expect(sessionState(normal, at(DEMO_SESSION_MS * 10), false, now)).toBe("ok")
  })
  it("notices map to fixed texts only", () => {
    expect(noticeText("demo_closed")).toBe(DEMO_CLOSED)
    expect(noticeText("deleted")).toBe("Your account was deleted.")
    expect(noticeText("<script>")).toBeNull()
    expect(noticeText(undefined)).toBeNull()
  })
})

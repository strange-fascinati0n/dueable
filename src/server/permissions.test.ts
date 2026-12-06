import { describe, expect, it } from "vitest"
import { ACTIONS, can, canGlobal, canSeeEmails, WRITE_ACTIONS, type Action } from "./permissions"

// Expected table: role → actions allowed. Every action not listed is denied.
const expected: Record<"leader" | "member" | "adviser", Action[]> = {
  leader: [...ACTIONS],
  member: [
    "project.view",
    "project.leave",
    "member.view",
    "task.view",
    "task.create",
    "task.editOwn",
    "task.comment",
    "deliverable.view",
    "submission.submitOwn",
    "peerReview.rate",
    "meeting.view",
    "meeting.checkIn",
    "meeting.respond",
    "meeting.cantAttend",
    "assistant.ask",
    "chat.view",
    "chat.send",
  ],
  adviser: [
    "project.view",
    "project.leave",
    "member.view",
    "member.viewEmail",
    "task.view",
    "task.comment",
    "deliverable.view",
    "deliverable.viewAll",
    "submission.viewAll",
    "submission.review",
    "activity.viewReviews",
    "insights.viewAll",
    "peerReview.viewResults",
    "report.view",
    "meeting.view",
    "meeting.checkIn",
    "meeting.respond",
    "assistant.ask",
    "copilot.risks.view",
    "chat.view",
    "chat.send",
  ],
}

describe("project role × action table", () => {
  for (const role of ["leader", "member", "adviser"] as const) {
    for (const action of ACTIONS) {
      const allowed = expected[role].includes(action)
      it(`${role} ${allowed ? "can" : "cannot"} ${action}`, () => {
        expect(can(role, action)).toBe(allowed)
      })
    }
  }

  it("signed out / non-member can do nothing", () => {
    for (const action of ACTIONS) {
      expect(can(null, action)).toBe(false)
      expect(can(undefined, action)).toBe(false)
    }
  })

  it("advisers cannot create or edit tasks or deliverables", () => {
    for (const a of [
      "task.create",
      "task.editAny",
      "task.editOwn",
      "deliverable.create",
      "deliverable.edit",
    ] as const) {
      expect(can("adviser", a)).toBe(false)
    }
  })

  it("only leaders edit the timeline (phases & milestones)", () => {
    expect(can("leader", "timeline.edit")).toBe(true)
    expect(can("member", "timeline.edit")).toBe(false)
    expect(can("adviser", "timeline.edit")).toBe(false)
    expect(WRITE_ACTIONS.has("timeline.edit")).toBe(true)
  })

  it("activity log: Leaders only, readable on archived projects", () => {
    expect(can("leader", "project.activityLog")).toBe(true)
    expect(can("member", "project.activityLog")).toBe(false)
    expect(can("adviser", "project.activityLog")).toBe(false)
    expect(WRITE_ACTIONS.has("project.activityLog")).toBe(false)
  })

  it("project export: Leaders only, allowed on archived projects", () => {
    expect(can("leader", "project.export")).toBe(true)
    expect(can("member", "project.export")).toBe(false)
    expect(can("adviser", "project.export")).toBe(false)
    expect(can(null, "project.export")).toBe(false)
    expect(WRITE_ACTIONS.has("project.export")).toBe(false)
  })

  it("insights and peer evaluation: who sees all, manages, rates, reads results", () => {
    expect(["leader", "adviser"].every((r) => can(r as "leader", "insights.viewAll"))).toBe(true)
    expect(can("member", "insights.viewAll")).toBe(false)
    expect(can("leader", "peerReview.manage")).toBe(true)
    expect(can("member", "peerReview.manage")).toBe(false)
    expect(can("adviser", "peerReview.manage")).toBe(false)
    expect(can("leader", "peerReview.rate")).toBe(true)
    expect(can("member", "peerReview.rate")).toBe(true)
    expect(can("adviser", "peerReview.rate")).toBe(false)
    expect(can("leader", "peerReview.viewResults")).toBe(true)
    expect(can("adviser", "peerReview.viewResults")).toBe(true)
    expect(can("member", "peerReview.viewResults")).toBe(false)
    // Views stay readable on archived projects; managing and rating are writes.
    expect(WRITE_ACTIONS.has("insights.viewAll")).toBe(false)
    expect(WRITE_ACTIONS.has("peerReview.viewResults")).toBe(false)
  })

  it("assistant.ask: all three roles, read-only (allowed on archived projects)", () => {
    for (const r of ["leader", "member", "adviser"] as const)
      expect(can(r, "assistant.ask")).toBe(true)
    expect(can(null, "assistant.ask")).toBe(false)
    expect(WRITE_ACTIONS.has("assistant.ask")).toBe(false)
    expect(WRITE_ACTIONS.has("peerReview.manage")).toBe(true)
    expect(WRITE_ACTIONS.has("peerReview.rate")).toBe(true)
  })

  it("reports: Leaders and Advisers view, only Leaders manage, Members neither", () => {
    expect(can("leader", "report.view")).toBe(true)
    expect(can("adviser", "report.view")).toBe(true)
    expect(can("member", "report.view")).toBe(false)
    expect(can("leader", "report.manage")).toBe(true)
    expect(can("adviser", "report.manage")).toBe(false)
    expect(can("member", "report.manage")).toBe(false)
    // Viewing works on archived projects; managing is a write.
    expect(WRITE_ACTIONS.has("report.view")).toBe(false)
    expect(WRITE_ACTIONS.has("report.manage")).toBe(true)
  })

  it("meetings: everyone views and checks in, only Leaders manage", () => {
    for (const role of ["leader", "member", "adviser"] as const) {
      expect(can(role, "meeting.view")).toBe(true)
      expect(can(role, "meeting.checkIn")).toBe(true)
    }
    expect(can("leader", "meeting.manage")).toBe(true)
    expect(can("member", "meeting.manage")).toBe(false)
    expect(can("adviser", "meeting.manage")).toBe(false)
    // Viewing works on archived projects; managing and checking in are writes.
    expect(WRITE_ACTIONS.has("meeting.view")).toBe(false)
    expect(WRITE_ACTIONS.has("meeting.manage")).toBe(true)
    expect(WRITE_ACTIONS.has("meeting.checkIn")).toBe(true)
  })

  it("meeting proposals: everyone answers; Advisers can't send \"I can't attend\"", () => {
    for (const role of ["leader", "member", "adviser"] as const) {
      expect(can(role, "meeting.respond")).toBe(true)
    }
    expect(can("leader", "meeting.cantAttend")).toBe(true)
    expect(can("member", "meeting.cantAttend")).toBe(true)
    expect(can("adviser", "meeting.cantAttend")).toBe(false)
    expect(can(null, "meeting.respond")).toBe(false)
    // Both are writes: refused on archived projects.
    expect(WRITE_ACTIONS.has("meeting.respond")).toBe(true)
    expect(WRITE_ACTIONS.has("meeting.cantAttend")).toBe(true)
  })

  it("co-pilot: Leaders and Advisers view risks; only Leaders act, extract and draft", () => {
    expect(can("leader", "copilot.risks.view")).toBe(true)
    expect(can("adviser", "copilot.risks.view")).toBe(true)
    expect(can("member", "copilot.risks.view")).toBe(false)
    for (const a of ["copilot.risks.act", "copilot.extract", "copilot.reportDraft"] as const) {
      expect(can("leader", a)).toBe(true)
      expect(can("adviser", a)).toBe(false)
      expect(can("member", a)).toBe(false)
      // New AI calls and changes are refused on archived projects.
      expect(WRITE_ACTIONS.has(a)).toBe(true)
    }
    // Stored risks stay readable on archived projects.
    expect(WRITE_ACTIONS.has("copilot.risks.view")).toBe(false)
  })

  it("decisions: only Leaders add, edit and remove; refused on archived projects", () => {
    expect(can("leader", "meeting.decisions")).toBe(true)
    expect(can("adviser", "meeting.decisions")).toBe(false)
    expect(can("member", "meeting.decisions")).toBe(false)
    expect(WRITE_ACTIONS.has("meeting.decisions")).toBe(true)
  })

  it("only leaders mark tasks done", () => {
    expect(can("leader", "task.markDone")).toBe(true)
    expect(can("member", "task.markDone")).toBe(false)
    expect(can("adviser", "task.markDone")).toBe(false)
  })
})

describe("global admin row", () => {
  it("only admin can manage users", () => {
    expect(canGlobal("admin", "admin.users")).toBe(true)
    expect(canGlobal("user", "admin.users")).toBe(false)
    expect(canGlobal(null, "admin.users")).toBe(false)
  })
})

describe("who sees emails", () => {
  it("leaders and advisers only", () => {
    expect(canSeeEmails("leader")).toBe(true)
    expect(canSeeEmails("adviser")).toBe(true)
    expect(canSeeEmails("member")).toBe(false)
    expect(canSeeEmails(null)).toBe(false)
  })
})

describe("write actions", () => {
  it("views are not writes; edits are", () => {
    expect(WRITE_ACTIONS.has("task.view")).toBe(false)
    expect(WRITE_ACTIONS.has("submission.viewAll")).toBe(false)
    expect(WRITE_ACTIONS.has("task.comment")).toBe(true)
    expect(WRITE_ACTIONS.has("submission.review")).toBe(true)
  })

  it("chat: everyone reads and sends, only Leaders moderate; sending and moderating are writes", () => {
    for (const r of ["leader", "member", "adviser"] as const) {
      expect(can(r, "chat.view")).toBe(true)
      expect(can(r, "chat.send")).toBe(true)
    }
    expect(can("leader", "chat.moderate")).toBe(true)
    expect(can("member", "chat.moderate")).toBe(false)
    expect(can("adviser", "chat.moderate")).toBe(false)
    expect(WRITE_ACTIONS.has("chat.view")).toBe(false)
    expect(WRITE_ACTIONS.has("chat.send")).toBe(true)
    expect(WRITE_ACTIONS.has("chat.moderate")).toBe(true)
  })
})

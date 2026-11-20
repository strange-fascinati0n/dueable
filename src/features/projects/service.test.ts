import { describe, expect, it } from "vitest"
import {
  breaksLastLeader,
  canActOnMember,
  formatInviteCode,
  generateInviteCode,
  INVITE_ALPHABET,
  joinRateLimited,
  joinState,
  normalizeInviteCode,
  progressPercent,
  rootDestination,
  starterTaskLabel,
  TEMPLATES,
} from "./service"

describe("invite codes", () => {
  it("generates 8 chars from the unambiguous alphabet", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInviteCode()
      expect(code).toHaveLength(8)
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch)
    }
    expect(generateInviteCode(() => 0)).toBe("AAAAAAAA")
    expect(generateInviteCode(() => 0.9999)).toBe("99999999")
  })
  it("never uses confusing characters", () => {
    for (const ch of "01ILO") expect(INVITE_ALPHABET).not.toContain(ch)
  })
  it("normalizes case, dash and spaces", () => {
    expect(normalizeInviteCode("k7p4-qx2m")).toBe("K7P4QX2M")
    expect(normalizeInviteCode(" K7P4 QX2M ")).toBe("K7P4QX2M")
    expect(normalizeInviteCode("K7P4QX2M")).toBe("K7P4QX2M")
  })
  it("rejects wrong length or characters", () => {
    expect(normalizeInviteCode("K7P4-QX2")).toBeNull()
    expect(normalizeInviteCode("K7P4-QX2MM")).toBeNull()
    expect(normalizeInviteCode("O0I1-QX2M")).toBeNull()
    expect(normalizeInviteCode("")).toBeNull()
  })
  it("formats with a dash", () => {
    expect(formatInviteCode("K7P4QX2M")).toBe("K7P4-QX2M")
  })
})

describe("last-Leader rule", () => {
  it("blocks the only Leader leaving, being removed or demoting", () => {
    expect(breaksLastLeader(1, { kind: "leave", targetRole: "leader" })).toBe(true)
    expect(breaksLastLeader(1, { kind: "remove", targetRole: "leader" })).toBe(true)
    expect(
      breaksLastLeader(1, { kind: "changeRole", targetRole: "leader", newRole: "member" }),
    ).toBe(true)
  })
  it("allows it when another Leader exists", () => {
    expect(breaksLastLeader(2, { kind: "leave", targetRole: "leader" })).toBe(false)
    expect(
      breaksLastLeader(2, { kind: "changeRole", targetRole: "leader", newRole: "adviser" }),
    ).toBe(false)
  })
  it("doesn't apply to non-leaders or leader→leader", () => {
    expect(breaksLastLeader(1, { kind: "leave", targetRole: "member" })).toBe(false)
    expect(
      breaksLastLeader(1, { kind: "changeRole", targetRole: "leader", newRole: "leader" }),
    ).toBe(false)
  })
})

describe("member actions", () => {
  it("only leaders act; leaders can't remove themselves", () => {
    expect(
      canActOnMember({ actorRole: "leader", actorId: "a", targetId: "b", kind: "remove" }),
    ).toBe(true)
    expect(
      canActOnMember({ actorRole: "leader", actorId: "a", targetId: "a", kind: "remove" }),
    ).toBe(false)
    expect(
      canActOnMember({ actorRole: "leader", actorId: "a", targetId: "a", kind: "changeRole" }),
    ).toBe(true)
    expect(
      canActOnMember({ actorRole: "member", actorId: "a", targetId: "b", kind: "remove" }),
    ).toBe(false)
    expect(
      canActOnMember({ actorRole: "adviser", actorId: "a", targetId: "b", kind: "changeRole" }),
    ).toBe(false)
  })
})

describe("join", () => {
  it("rate limits at 10 attempts", () => {
    expect(joinRateLimited(9)).toBe(false)
    expect(joinRateLimited(10)).toBe(true)
  })
  it("invalid, disabled or archived codes can't be joined; members are redirected", () => {
    const base = { found: true, inviteEnabled: true, archived: false, alreadyMember: false }
    expect(joinState(base)).toEqual({ kind: "can_join" })
    expect(joinState({ ...base, found: false })).toEqual({ kind: "invalid" })
    expect(joinState({ ...base, inviteEnabled: false })).toEqual({ kind: "invalid" })
    expect(joinState({ ...base, archived: true })).toEqual({ kind: "invalid" })
    expect(joinState({ ...base, alreadyMember: true })).toEqual({ kind: "already_member" })
  })
})

describe("progress", () => {
  it("0 tasks → null; rounds", () => {
    expect(progressPercent(0, 0)).toBeNull()
    expect(progressPercent(15, 24)).toBe(63)
    expect(progressPercent(24, 24)).toBe(100)
  })
})

describe("templates", () => {
  it("have the spec task counts", () => {
    expect(TEMPLATES.thesis.tasks).toHaveLength(8)
    expect(TEMPLATES.org_event.tasks).toHaveLength(7)
    expect(TEMPLATES.grant.tasks).toHaveLength(6)
    expect(TEMPLATES.blank.tasks).toHaveLength(0)
    expect(starterTaskLabel("thesis")).toBe("8 starter tasks")
  })
})

describe("root destination", () => {
  it("last project if still member and active, else /projects", () => {
    expect(rootDestination({ id: "p1", isMember: true, archived: false })).toBe("/p/p1")
    expect(rootDestination({ id: "p1", isMember: false, archived: false })).toBe("/projects")
    expect(rootDestination({ id: "p1", isMember: true, archived: true })).toBe("/projects")
    expect(rootDestination(null)).toBe("/projects")
  })
})

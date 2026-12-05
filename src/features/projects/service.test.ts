import { describe, expect, it } from "vitest"
import {
  inactiveInfo,
  inactiveLine,
  showInactive,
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

describe("inactive members", () => {
  // Manila midnight Dec 5, 2026 = 2026-12-04T16:00Z
  const now = new Date("2026-12-05T02:00:00Z") // Dec 5, 10:00 AM Manila
  it("59 days → not inactive; 60 → inactive", () => {
    expect(inactiveInfo(new Date("2026-10-07T02:00:00Z"), now).inactive).toBe(false) // Oct 7 = 59
    expect(inactiveInfo(new Date("2026-10-06T02:00:00Z"), now)).toEqual({
      inactive: true,
      lastActiveDay: "2026-10-06",
    })
  })
  it("counts Manila calendar days across a Manila midnight", () => {
    // Oct 6, 11:59 PM Manila (15:59Z) is still Oct 6 → 60 days; Oct 7, 12:00 AM (16:00Z) → 59.
    expect(inactiveInfo(new Date("2026-10-06T15:59:00Z"), now).inactive).toBe(true)
    expect(inactiveInfo(new Date("2026-10-06T16:00:00Z"), now).inactive).toBe(false)
  })
  it("unknown last-seen never counts", () => {
    expect(inactiveInfo(null, now).inactive).toBe(false)
  })
  it("second line per case", () => {
    const base = { lastActiveDay: "2026-09-30" }
    expect(inactiveLine({ ...base, role: "member", openTasks: 3 })).toEqual({
      text: "Last active Sep 30, 2026 · 3 open tasks",
      showTasksLink: true,
    })
    expect(inactiveLine({ ...base, role: "member", openTasks: 0 }).text).toBe(
      "Last active Sep 30, 2026 · No open tasks",
    )
    expect(inactiveLine({ ...base, role: "adviser", openTasks: 2 })).toEqual({
      text: "Last active Sep 30, 2026",
      showTasksLink: false,
    })
  })
  it("Leaders only, never own row", () => {
    expect(showInactive("leader", false)).toBe(true)
    expect(showInactive("leader", true)).toBe(false)
    expect(showInactive("member", false)).toBe(false)
    expect(showInactive("adviser", false)).toBe(false)
  })
})

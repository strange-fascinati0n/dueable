import { describe, expect, it } from "vitest"
import {
  anonymizedUser,
  DELETED_NAME,
  deleteInput,
  isDeleteConfirmed,
  isDeletedName,
  type MembershipRow,
  soleLeaderBlocks,
} from "./service"

const row = (over: Partial<MembershipRow>): MembershipRow => ({
  projectId: "p1",
  projectName: "Thesis Group 3",
  archived: false,
  myRole: "leader",
  activeLeaders: 1,
  activeMembers: 4,
  ...over,
})

describe("sole Leader check", () => {
  it("one Leader + members → blocked, fix via Members", () => {
    expect(soleLeaderBlocks([row({})])).toEqual([
      { projectId: "p1", projectName: "Thesis Group 3", fix: "members" },
    ])
  })
  it("two Leaders → allowed", () => {
    expect(soleLeaderBlocks([row({ activeLeaders: 2 })])).toEqual([])
  })
  it("archived project → ignored", () => {
    expect(soleLeaderBlocks([row({ archived: true })])).toEqual([])
  })
  it("only member → blocked with archive hint", () => {
    expect(soleLeaderBlocks([row({ activeMembers: 1 })])[0].fix).toBe("archive")
  })
  it("Members and Advisers are never blocked", () => {
    expect(soleLeaderBlocks([row({ myRole: "member" }), row({ myRole: "adviser" })])).toEqual([])
  })
})

describe("anonymization", () => {
  it("erases name, email, photo and last project; marks deleted", () => {
    const now = new Date("2026-11-22T03:00:00Z")
    const p = anonymizedUser("u-1", now)
    expect(p).toEqual({
      name: DELETED_NAME,
      email: "deleted-u-1@deleted.invalid",
      emailVerified: false,
      image: null,
      nickname: null,
      avatarKey: null,
      avatarSource: "none",
      lastProjectId: null,
      lastSeenAt: null,
      deletedAt: now,
    })
    // consent record is kept (not part of the patch)
    expect("consentedAt" in p).toBe(false)
  })
  it("deleted display name", () => {
    expect(isDeletedName("Deleted user")).toBe(true)
    expect(isDeletedName("Ana Reyes")).toBe(false)
    expect(isDeletedName(null)).toBe(false)
  })
})

describe("confirmation text", () => {
  it("must be exactly DELETE", () => {
    expect(isDeleteConfirmed("DELETE")).toBe(true)
    for (const t of ["delete", "DELETE ", " DELETE", "Delete", ""]) {
      expect(isDeleteConfirmed(t)).toBe(false)
      expect(deleteInput.safeParse({ confirm: t }).success).toBe(false)
    }
    expect(deleteInput.safeParse({ confirm: "DELETE" }).success).toBe(true)
  })
})

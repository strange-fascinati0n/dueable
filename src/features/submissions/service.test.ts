import { describe, expect, it } from "vitest"
import {
  APPROVED_LOCKED,
  assigneesFor,
  canSeeSubmission,
  checkReview,
  checkSubmit,
  counts,
  dueBadge,
  isLate,
  memberAction,
  NOT_ASSIGNED,
  personStatus,
  previewKind,
  REVISION_COMMENT_REQUIRED,
  sortPeople,
  statusLabelFor,
} from "./service"

// Sep 17, 2026, 11:59 PM Manila
const due = new Date("2026-09-17T15:59:00Z")

describe("person status at the deadline (Manila)", () => {
  it("not submitted before, overdue after", () => {
    expect(personStatus(null, due, new Date("2026-09-17T15:58:59Z"))).toBe("not_submitted")
    expect(personStatus(null, due, new Date("2026-09-17T15:59:00Z"))).toBe("not_submitted")
    expect(personStatus(null, due, new Date("2026-09-17T15:59:01Z"))).toBe("overdue")
  })
  it("existing submission keeps its status", () => {
    expect(personStatus({ status: "needs_revision" }, due, new Date("2026-10-01T00:00:00Z"))).toBe(
      "needs_revision",
    )
  })
  it("late = latest version after the deadline", () => {
    expect(isLate(new Date("2026-09-17T15:59:00Z"), due)).toBe(false)
    expect(isLate(new Date("2026-09-17T16:00:00Z"), due)).toBe(true)
    expect(isLate(null, due)).toBe(false)
  })
  it("due soon within 48h, closed after", () => {
    expect(dueBadge(due, new Date("2026-09-15T16:00:00Z"))).toBe("due_soon")
    expect(dueBadge(due, new Date("2026-09-14T00:00:00Z"))).toBeNull()
    expect(dueBadge(due, new Date("2026-09-18T00:00:00Z"))).toBe("closed")
  })
})

describe("who may submit / resubmit", () => {
  it("assigned people can submit and resubmit until approved", () => {
    expect(checkSubmit({ isAssigned: true, status: null })).toEqual({ ok: true })
    expect(checkSubmit({ isAssigned: true, status: "submitted" })).toEqual({ ok: true })
    expect(checkSubmit({ isAssigned: true, status: "needs_revision" })).toEqual({ ok: true })
    expect(checkSubmit({ isAssigned: true, status: "approved" })).toEqual({
      ok: false,
      error: APPROVED_LOCKED,
    })
    expect(checkSubmit({ isAssigned: false, status: null })).toEqual({
      ok: false,
      error: NOT_ASSIGNED,
    })
  })
  it("all_members = active Member role; selected = chosen Leaders/Members only", () => {
    const members = [
      { userId: "carlo", role: "leader" as const },
      { userId: "ana", role: "member" as const },
      { userId: "ben", role: "member" as const },
      { userId: "maria", role: "adviser" as const },
    ]
    expect(assigneesFor("all_members", [], members)).toEqual(["ana", "ben"])
    expect(assigneesFor("selected", ["carlo", "maria", "ghost", "ana", "ana"], members)).toEqual([
      "carlo",
      "ana",
    ])
  })
})

describe("review", () => {
  const base = {
    role: "adviser" as const,
    versionId: "v2",
    latestVersionId: "v2",
    latestVersionNumber: 2,
    status: "submitted" as const,
    decision: "approved" as const,
    comment: null,
  }
  it("leaders and advisers review the latest version", () => {
    expect(checkReview(base)).toEqual({ ok: true })
    expect(checkReview({ ...base, role: "leader" })).toEqual({ ok: true })
    expect(checkReview({ ...base, role: "member" }).ok).toBe(false)
  })
  it("refuses a stale version with exact wording", () => {
    expect(
      checkReview({ ...base, versionId: "v2", latestVersionId: "v3", latestVersionNumber: 3 }),
    ).toEqual({
      ok: false,
      error: "A newer version was submitted. Review v3 instead.",
      stale: true,
    })
  })
  it("needs revision requires a comment", () => {
    expect(checkReview({ ...base, decision: "needs_revision", comment: "  " })).toEqual({
      ok: false,
      error: REVISION_COMMENT_REQUIRED,
    })
    expect(
      checkReview({ ...base, decision: "needs_revision", comment: "Fix the citations" }).ok,
    ).toBe(true)
  })
})

describe("counts and order", () => {
  it('"x / y submitted" and to-review', () => {
    expect(
      counts(["submitted", "approved", "not_submitted", "overdue", "needs_revision", "submitted"]),
    ).toEqual({
      submitted: 4,
      total: 6,
      toReview: 2,
    })
    expect(counts([])).toEqual({ submitted: 0, total: 0, toReview: 0 })
  })
  it("people sort: to review, needs revision, not submitted/overdue, approved", () => {
    const sorted = sortPeople([
      { name: "Cy", status: "approved" as const },
      { name: "Ben", status: "not_submitted" as const },
      { name: "Ana", status: "submitted" as const },
      { name: "Dee", status: "needs_revision" as const },
      { name: "Al", status: "overdue" as const },
    ]).map((p) => p.name)
    expect(sorted).toEqual(["Ana", "Dee", "Al", "Ben", "Cy"])
  })
})

describe("visibility and wording", () => {
  it("files only for submitter, leaders, advisers", () => {
    expect(canSeeSubmission({ id: "ana", role: "member" }, "ana")).toBe(true)
    expect(canSeeSubmission({ id: "ben", role: "member" }, "ana")).toBe(false)
    expect(canSeeSubmission({ id: "x", role: "adviser" }, "ana")).toBe(true)
    expect(canSeeSubmission({ id: "x", role: "leader" }, "ana")).toBe(true)
  })
  it("member sees Waiting for review; actions per status", () => {
    expect(statusLabelFor("submitted", true)).toBe("Waiting for review")
    expect(statusLabelFor("submitted", false)).toBe("Submitted")
    expect(memberAction("overdue")).toBe("Submit")
    expect(memberAction("needs_revision")).toBe("Revise")
    expect(memberAction("approved")).toBe("View")
  })
  it("preview kind", () => {
    expect(previewKind({ kind: "file", mimeType: "image/png" })).toBe("image")
    expect(previewKind({ kind: "file", mimeType: "application/pdf" })).toBe("pdf")
    expect(
      previewKind({
        kind: "file",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    ).toBe("office")
    expect(previewKind({ kind: "link", mimeType: null })).toBe("link")
  })
})

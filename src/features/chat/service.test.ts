import { describe, expect, it } from "vitest"
import {
  canEdit,
  canRemove,
  chatBadge,
  cleanMentions,
  composerState,
  countUnread,
  dayLabel,
  decodeForEdit,
  EDIT_WINDOW_MS,
  encodeMentions,
  layoutMessages,
  mentionIds,
  mentionRecipients,
  mergeMessages,
  normalizeBody,
  rateLimited,
  REMOVED_BY_LEADER,
  REMOVED_OWN,
  removedLabel,
  safeHref,
  segments,
  shownLength,
  taskRefs,
} from "./service"

const ME = "11111111-1111-4111-8111-111111111111"
const ANA = "22222222-2222-4222-8222-222222222222"
const BEN = "33333333-3333-4333-8333-333333333333"
const now = new Date("2026-11-23T04:00:00Z") // Mon, Nov 23, 12:00 PM Manila

const msg = (o: Partial<{ authorId: string; createdAt: Date; removedAt: Date | null }> = {}) => ({
  authorId: ME,
  createdAt: new Date(now.getTime() - 60_000),
  removedAt: null,
  ...o,
})

describe("edit window", () => {
  it("own message within 15 minutes, inclusive", () => {
    expect(canEdit(msg(), ME, false, now)).toBe(true)
    const edge = msg({ createdAt: new Date(now.getTime() - EDIT_WINDOW_MS) })
    expect(canEdit(edge, ME, false, now)).toBe(true)
    const late = msg({ createdAt: new Date(now.getTime() - EDIT_WINDOW_MS - 1) })
    expect(canEdit(late, ME, false, now)).toBe(false)
  })
  it("never someone else's, a removed one or on an archived project", () => {
    expect(canEdit(msg({ authorId: ANA }), ME, false, now)).toBe(false)
    expect(canEdit(msg({ removedAt: now }), ME, false, now)).toBe(false)
    expect(canEdit(msg(), ME, true, now)).toBe(false)
  })
})

describe("remove", () => {
  it("own any time, for every role", () => {
    const old = msg({ createdAt: new Date("2026-01-01T00:00:00Z") })
    for (const r of ["leader", "member", "adviser"] as const) {
      expect(canRemove(old, ME, r, false)).toBe(true)
    }
  })
  it("others' only for Leaders", () => {
    const theirs = msg({ authorId: ANA })
    expect(canRemove(theirs, ME, "leader", false)).toBe(true)
    expect(canRemove(theirs, ME, "member", false)).toBe(false)
    expect(canRemove(theirs, ME, "adviser", false)).toBe(false)
    expect(canRemove(theirs, ME, null, false)).toBe(false)
  })
  it("archived projects are read-only; removed stays removed", () => {
    expect(canRemove(msg(), ME, "leader", true)).toBe(false)
    expect(canRemove(msg({ removedAt: now }), ME, "leader", false)).toBe(false)
  })
  it("placeholder says who removed it", () => {
    expect(removedLabel({ authorId: ANA, removedById: ANA })).toBe(REMOVED_OWN)
    expect(removedLabel({ authorId: ANA, removedById: null })).toBe(REMOVED_OWN)
    expect(removedLabel({ authorId: ANA, removedById: ME })).toBe(REMOVED_BY_LEADER)
  })
})

describe("rate limit", () => {
  it("10 per minute: the 11th is refused", () => {
    expect(rateLimited(9)).toBe(false)
    expect(rateLimited(10)).toBe(true)
  })
})

describe("body text", () => {
  it("keeps line breaks, drops control characters, trims", () => {
    expect(normalizeBody("  hi\r\nthere\u0007\t!  ")).toBe("hi\nthere\t!")
  })
  it("composer counter, limit and send state", () => {
    expect(composerState("   ").canSend).toBe(false)
    expect(composerState("a".repeat(1799)).showCounter).toBe(false)
    expect(composerState("a".repeat(1800)).showCounter).toBe(true)
    expect(composerState("a".repeat(2000)).canSend).toBe(true)
    const over = composerState("a".repeat(2001))
    expect(over.tooLong).toBe(true)
    expect(over.canSend).toBe(false)
    expect(composerState("👨‍👩‍👧".repeat(2000)).tooLong).toBe(false) // an emoji counts as one
  })
})

describe("mentions", () => {
  const picked = [
    { id: ANA, name: "Ana" },
    { id: BEN, name: "Ana Reyes" },
  ]
  it("encodes picked names, longest first, only at a word end", () => {
    expect(encodeMentions("hi @Ana Reyes and @Ana, not @Anabel", picked)).toBe(
      `hi @{${BEN}} and @{${ANA}}, not @Anabel`,
    )
  })
  it("extracts unique ids and decodes for editing", () => {
    const body = `@{${ANA}} ping @{${ANA}} and @{${BEN}}`
    expect(mentionIds(body)).toEqual([ANA, BEN])
    const d = decodeForEdit(body, { [ANA]: "Ana" })
    expect(d.text).toBe("@Ana ping @Ana and @Deleted user")
    expect(d.picked.map((p) => p.id)).toEqual([ANA, BEN])
  })
  it("drops tokens for people who aren't allowed", () => {
    expect(cleanMentions(`@{${ANA}} @{${BEN}}`, new Set([ANA]))).toBe(`@{${ANA}} @`)
  })
  it("shown length counts a mention as @Name", () => {
    expect(shownLength(`@{${ANA}}!`, { [ANA]: "Ana" })).toBe(5)
  })
  it("recipients: active members, not the author, not already mentioned", () => {
    const active = new Set([ME, ANA])
    expect(mentionRecipients([ANA, ANA, BEN, ME], active, ME)).toEqual([ANA])
    expect(mentionRecipients([ANA], active, ME, [ANA])).toEqual([])
  })
})

describe("segments", () => {
  const ctx = { names: { [ANA]: "Ana" }, taskNumbers: new Set([6]) }
  it("links http/https URLs and trims sentence punctuation", () => {
    expect(segments("see https://example.com/a_(b). ok", ctx)).toEqual([
      { type: "text", text: "see " },
      { type: "link", href: "https://example.com/a_(b)", text: "https://example.com/a_(b)" },
      { type: "text", text: ". ok" },
    ])
    expect(segments("(http://x.ph/y)", ctx)[1]).toMatchObject({ text: "http://x.ph/y" })
  })
  it("never links other schemes", () => {
    expect(segments("javascript:alert(1) ftp://x.com", ctx)).toEqual([
      { type: "text", text: "javascript:alert(1) ftp://x.com" },
    ])
    expect(safeHref("javascript:alert(1)")).toBeNull()
  })
  it("#N links only existing tasks, not inside words or URLs", () => {
    expect(segments("do #6 and #7, a#6", ctx)).toEqual([
      { type: "text", text: "do " },
      { type: "task", number: 6, text: "#6" },
      { type: "text", text: " and #7, a#6" },
    ])
    expect(taskRefs("#6 #7 https://x.com/#8")).toEqual([6, 7])
  })
  it("mentions show current names; unknown → Deleted user", () => {
    expect(segments(`hi @{${ANA}} @{${BEN}}`, ctx)).toEqual([
      { type: "text", text: "hi " },
      { type: "mention", userId: ANA, text: "@Ana" },
      { type: "text", text: " " },
      { type: "mention", userId: BEN, text: "@Deleted user" },
    ])
  })
})

describe("layout", () => {
  it("day labels in Manila", () => {
    expect(dayLabel(new Date("2026-11-22T16:00:00Z"), now)).toBe("Today") // 00:00 Nov 23 Manila
    expect(dayLabel(new Date("2026-11-22T15:59:00Z"), now)).toBe("Yesterday")
    expect(dayLabel(new Date("2026-11-19T04:00:00Z"), now)).toBe("Thu, Nov 19")
    expect(dayLabel(new Date("2025-11-19T04:00:00Z"), now)).toBe("Wed, Nov 19, 2025")
  })
  it("groups one author within 5 minutes on the same day", () => {
    const t = (iso: string, authorId = ANA) => ({ authorId, createdAt: new Date(iso) })
    const out = layoutMessages(
      [
        t("2026-11-22T15:50:00Z"), // Nov 22, 11:50 PM
        t("2026-11-22T15:55:00Z"), // +5 min exactly → grouped
        t("2026-11-22T16:01:00Z"), // new Manila day
        t("2026-11-22T16:02:00Z", BEN), // new author
        t("2026-11-22T16:08:00Z", BEN), // +6 min → new group
      ],
      now,
    )
    expect(out.map((o) => o.first)).toEqual([true, false, true, true, true])
    expect(out.map((o) => o.day)).toEqual(["Yesterday", null, "Today", null, null])
  })
})

describe("unread", () => {
  const items = [
    { authorId: ANA, createdAt: new Date("2026-11-23T01:00:00Z"), removedAt: null },
    { authorId: ANA, createdAt: new Date("2026-11-23T02:00:00Z"), removedAt: now },
    { authorId: ME, createdAt: new Date("2026-11-23T02:30:00Z"), removedAt: null },
    { authorId: BEN, createdAt: new Date("2026-11-23T03:00:00Z"), removedAt: null },
  ]
  it("others' messages after the marker, not removed", () => {
    expect(countUnread(items, ME, null)).toBe(2)
    expect(countUnread(items, ME, new Date("2026-11-23T01:00:00Z"))).toBe(1)
  })
  it("badge caps at 9+", () => {
    expect(chatBadge(0)).toBeNull()
    expect(chatBadge(9)).toBe("9")
    expect(chatBadge(10)).toBe("9+")
  })
  it("merges changed rows by id, oldest first", () => {
    const a = { id: "a", createdAt: new Date(1), v: 1 }
    const b = { id: "b", createdAt: new Date(2), v: 1 }
    const out = mergeMessages(
      [a, b],
      [
        { ...a, v: 2 },
        { id: "c", createdAt: new Date(3), v: 1 },
      ],
    )
    expect(out.map((m) => `${m.id}${m.v}`)).toEqual(["a2", "b1", "c1"])
  })
})

import { describe, expect, it } from "vitest"
import type { NotificationKind } from "@/server/db/schema/notifications"
import {
  applySetting,
  BELL_GROUP_KEYS,
  BELL_GROUPS,
  bellGroupOf,
  cleanMuted,
  DEFAULT_PREFS,
  dropMuted,
  isMuted,
  settingInput,
  settingToast,
} from "./service"

const ALL_KINDS: NotificationKind[] = [
  "task_due_soon",
  "task_overdue",
  "deliverable_due_soon",
  "deliverable_overdue",
  "task_assigned",
  "deliverable_assigned",
  "submission_received",
  "submission_approved",
  "submission_needs_revision",
  "meeting_scheduled",
  "meeting_changed",
  "meeting_cancelled",
  "meeting_today",
  "meeting_proposed",
  "meeting_proposal_changed",
  "meeting_cant_attend",
  "chat_mention",
  "new_sign_in",
  "risk_high",
]

describe("bell groups and the mute rule", () => {
  it("every kind but sign-in alerts belongs to exactly one group", () => {
    for (const k of ALL_KINDS) {
      const groups = BELL_GROUP_KEYS.filter((g) =>
        (BELL_GROUPS[g] as readonly string[]).includes(k),
      )
      expect(groups.length).toBe(k === "new_sign_in" ? 0 : 1)
    }
  })

  it.each(BELL_GROUP_KEYS)("muting %s mutes only its kinds", (group) => {
    for (const k of ALL_KINDS) {
      expect(isMuted(k, [group])).toBe(bellGroupOf(k) === group)
    }
  })

  it("sign-in alerts are never muted, whatever is saved", () => {
    expect(isMuted("new_sign_in", [...BELL_GROUP_KEYS, "new_sign_in", "security"])).toBe(false)
  })

  it("nothing saved → nothing muted", () => {
    for (const k of ALL_KINDS) {
      expect(isMuted(k, [])).toBe(false)
      expect(isMuted(k, null)).toBe(false)
    }
  })

  it("chat mentions and early warnings map as the page names them", () => {
    expect(isMuted("chat_mention", ["chat_mentions"])).toBe(true)
    expect(isMuted("risk_high", ["early_warnings"])).toBe(true)
    expect(isMuted("meeting_today", ["meetings"])).toBe(true)
    expect(isMuted("task_overdue", ["deadlines"])).toBe(true)
    expect(isMuted("submission_received", ["reviews"])).toBe(true)
  })

  it("unknown saved values are dropped", () => {
    expect(cleanMuted(["chat_mentions", "new_sign_in", "x"])).toEqual(["chat_mentions"])
  })
})

describe("settings", () => {
  it("rejects a sign-in alert switch", () => {
    expect(
      settingInput.safeParse({ setting: "bell", group: "new_sign_in", on: false }).success,
    ).toBe(false)
  })

  it("bell off mutes, bell on unmutes", () => {
    const off = applySetting(DEFAULT_PREFS, { setting: "bell", group: "meetings", on: false })
    expect(off.mutedKinds).toEqual(["meetings"])
    const on = applySetting(off, { setting: "bell", group: "meetings", on: true })
    expect(on.mutedKinds).toEqual([])
  })

  it("photo and AI switches change only their own field", () => {
    const p = applySetting(DEFAULT_PREFS, { setting: "hidePhoto", on: true })
    expect(p).toEqual({ ...DEFAULT_PREFS, hidePhoto: true })
    const a = applySetting(p, { setting: "aiOptOut", on: true })
    expect(a).toEqual({ hidePhoto: true, aiOptOut: true, mutedKinds: [] })
  })

  it("toasts", () => {
    expect(settingToast({ setting: "aiOptOut", on: true })).toBe(
      "Your tasks are kept out of the AI.",
    )
    expect(settingToast({ setting: "bell", group: "chat_mentions", on: false })).toBe(
      "Chat mentions notifications turned off.",
    )
  })
})

describe("dropMuted", () => {
  it("removes only the recipient's muted kinds and keeps sign-in alerts", () => {
    const rows = [
      { userId: "a", kind: "chat_mention" as const },
      { userId: "b", kind: "chat_mention" as const },
      { userId: "a", kind: "new_sign_in" as const },
      { userId: "a", kind: "task_assigned" as const },
    ]
    const muted = new Map([["a", ["chat_mentions", "assignments"]]])
    expect(dropMuted(rows, muted)).toEqual([rows[1], rows[2]])
    expect(dropMuted(rows, new Map())).toEqual(rows)
  })
})

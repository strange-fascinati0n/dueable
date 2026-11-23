import { describe, expect, it } from "vitest"
import {
  CALENDAR_SCOPE,
  canSync,
  eventPayload,
  eventsUrl,
  googleFormOption,
  isCalendarConnected,
  parseScopes,
  patchPayload,
  readMeetLink,
  scopeWithoutCalendar,
} from "./service"

const m = {
  id: "11111111-1111-4111-8111-111111111111",
  projectId: "22222222-2222-4222-8222-222222222222",
  title: "Chapter 3 planning",
  startsAt: new Date("2026-11-26T08:00:00Z"),
  endsAt: new Date("2026-11-26T09:00:00Z"),
}
const APP = "https://dueable.vercel.app/"

describe("connection state", () => {
  // Mock token row: Better Auth stores scopes comma-joined; tokens are opaque strings.
  const row = (scope: string, refreshToken: string | null = "mock-refresh") => ({
    scope,
    refreshToken,
  })
  it("connected = calendar scope + refresh token", () => {
    expect(isCalendarConnected(row(`openid,email,profile,${CALENDAR_SCOPE}`))).toBe(true)
    expect(isCalendarConnected(row(`openid email ${CALENDAR_SCOPE}`))).toBe(true)
    expect(isCalendarConnected(row("openid,email,profile"))).toBe(false)
    expect(isCalendarConnected(row(`openid,${CALENDAR_SCOPE}`, null))).toBe(false)
    expect(isCalendarConnected(null)).toBe(false)
  })
  it("disconnect drops only the calendar scope", () => {
    expect(scopeWithoutCalendar(`openid,email,profile,${CALENDAR_SCOPE}`)).toBe(
      "openid,email,profile",
    )
    expect(parseScopes(null)).toEqual([])
  })
})

describe("form line", () => {
  const base = { userId: "carlo", isDemo: false, connected: false }
  it("new meetings: connect hint or checkbox; nothing in the demo", () => {
    expect(googleFormOption({ ...base, meeting: null })).toEqual({ kind: "connect" })
    expect(googleFormOption({ ...base, connected: true, meeting: null })).toEqual({
      kind: "checkbox",
    })
    expect(googleFormOption({ ...base, isDemo: true, meeting: null })).toEqual({ kind: "none" })
  })
  it("edits: owner syncs, other Leaders see a note, plain meetings nothing", () => {
    const g = { googleOwnerId: "carlo", googleOwnerName: "Carlo Mendoza" }
    expect(googleFormOption({ ...base, connected: true, meeting: g })).toEqual({ kind: "owner" })
    expect(googleFormOption({ ...base, meeting: g })).toEqual({ kind: "ownerDisconnected" })
    expect(googleFormOption({ ...base, userId: "ana", meeting: g })).toEqual({
      kind: "other",
      ownerName: "Carlo Mendoza",
    })
    expect(
      googleFormOption({ ...base, meeting: { googleOwnerId: null, googleOwnerName: null } }),
    ).toEqual({ kind: "none" })
  })
  it("only the owner, as an active connected Leader, syncs", () => {
    expect(canSync({ googleOwnerId: "carlo" }, "carlo", true, true)).toBe(true)
    expect(canSync({ googleOwnerId: "carlo" }, "ana", true, true)).toBe(false)
    expect(canSync({ googleOwnerId: "carlo" }, "carlo", false, true)).toBe(false)
    expect(canSync({ googleOwnerId: "carlo" }, "carlo", true, false)).toBe(false)
    expect(canSync({ googleOwnerId: null }, "carlo", true, true)).toBe(false)
  })
})

describe("event payloads", () => {
  it("insert: title, Manila time, Meet request, link back; no attendees or other data", () => {
    const body = eventPayload(m, APP, "req-1")
    expect(body).toEqual({
      summary: "Chapter 3 planning",
      start: { dateTime: "2026-11-26T08:00:00.000Z", timeZone: "Asia/Manila" },
      end: { dateTime: "2026-11-26T09:00:00.000Z", timeZone: "Asia/Manila" },
      description: `Dueable meeting: https://dueable.vercel.app/p/${m.projectId}/meetings/${m.id}`,
      source: {
        title: "Dueable",
        url: `https://dueable.vercel.app/p/${m.projectId}/meetings/${m.id}`,
      },
      conferenceData: {
        createRequest: { requestId: "req-1", conferenceSolutionKey: { type: "hangoutsMeet" } },
      },
    })
    expect(body).not.toHaveProperty("attendees")
    expect(body).not.toHaveProperty("location")
  })
  it("each attempt gets its own requestId", () => {
    expect(eventPayload(m, APP, "a").conferenceData.createRequest.requestId).not.toBe(
      eventPayload(m, APP, "b").conferenceData.createRequest.requestId,
    )
  })
  it("patch: only changed title/time; nothing when unchanged", () => {
    const later = new Date("2026-11-27T08:00:00Z")
    expect(patchPayload(m, { ...m, startsAt: later })).toEqual({
      start: { dateTime: later.toISOString(), timeZone: "Asia/Manila" },
    })
    expect(patchPayload(m, { ...m, title: "Chapter 3 review" })).toEqual({
      summary: "Chapter 3 review",
    })
    expect(patchPayload(m, { ...m })).toBeNull()
  })
  it("calls never notify anyone and keep conference data", () => {
    expect(eventsUrl()).toBe(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=none",
    )
    expect(eventsUrl("abc")).toContain("/events/abc?")
  })
})

describe("Meet link", () => {
  it("ready: the video entry point (https only)", () => {
    expect(
      readMeetLink({
        conferenceData: {
          entryPoints: [
            { entryPointType: "phone", uri: "tel:+1" },
            { entryPointType: "video", uri: "https://meet.google.com/abc-defg-hij" },
          ],
        },
      }),
    ).toBe("https://meet.google.com/abc-defg-hij")
    expect(readMeetLink({ hangoutLink: "https://meet.google.com/xyz" })).toBe(
      "https://meet.google.com/xyz",
    )
  })
  it("pending: no link yet", () => {
    expect(
      readMeetLink({ conferenceData: { createRequest: { status: { statusCode: "pending" } } } }),
    ).toBeNull()
    expect(readMeetLink(null)).toBeNull()
    expect(readMeetLink({ hangoutLink: "javascript:alert(1)" })).toBeNull()
  })
})

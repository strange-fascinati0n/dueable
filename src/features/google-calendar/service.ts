// Pure rules for the optional Google Calendar link: connection state, which form line shows,
// who may sync, and the exact event payloads (least data: title, time, Meet link, link back).

export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events"
export const TIMEZONE = "Asia/Manila"

export const CONNECTED_TOAST = "Google Calendar connected."
export const NOT_CONNECTED_TOAST = "Google Calendar wasn't connected."
export const DISCONNECTED_TOAST = "Google Calendar disconnected."
export const CONNECT_TEXT =
  "Connect to create Google Meet links and add meetings to your own calendar. Google will show a warning because Dueable isn't verified yet."
export const DISCONNECT_CONFIRM_TITLE = "Disconnect Google Calendar?"
export const DISCONNECT_CONFIRM_TEXT =
  "Existing Meet links keep working; new meetings won't get links automatically."
export const NO_MEET_LINK = "No Meet link yet."
export const MEET_RETRY_FAILED = "Google didn't create a Meet link. Try again in a moment."
export const MEET_LINK_READY = "Meet link added"
export const OWNER_DISCONNECTED_NOTE =
  "Your Google Calendar isn't connected, so changes here won't update it."

/** Scopes as Better Auth stores them (comma-joined; tolerate spaces). */
export function parseScopes(scope: string | null | undefined): string[] {
  return (scope ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Connected = calendar scope granted and a refresh token stored (offline access). */
export function isCalendarConnected(
  account: { scope: string | null; refreshToken: string | null } | null | undefined,
): boolean {
  if (!account?.refreshToken) return false
  return parseScopes(account.scope).includes(CALENDAR_SCOPE)
}

/** Scope string after Disconnect: everything except the calendar scope. */
export function scopeWithoutCalendar(scope: string | null | undefined): string {
  return parseScopes(scope)
    .filter((s) => s !== CALENDAR_SCOPE)
    .join(",")
}

export type GoogleFormOption =
  | { kind: "none" }
  | { kind: "connect" }
  | { kind: "checkbox" }
  | { kind: "owner" }
  | { kind: "ownerDisconnected" }
  | { kind: "other"; ownerName: string }

/** Which Google line the schedule/edit form shows. */
export function googleFormOption(input: {
  userId: string
  isDemo: boolean
  connected: boolean
  meeting: { googleOwnerId: string | null; googleOwnerName: string | null } | null
}): GoogleFormOption {
  const { meeting } = input
  if (!meeting) {
    if (input.isDemo) return { kind: "none" }
    return input.connected ? { kind: "checkbox" } : { kind: "connect" }
  }
  if (!meeting.googleOwnerId) return { kind: "none" }
  if (meeting.googleOwnerId === input.userId) {
    return input.connected ? { kind: "owner" } : { kind: "ownerDisconnected" }
  }
  return { kind: "other", ownerName: meeting.googleOwnerName ?? "another Leader" }
}

/**
 * Only the Leader whose calendar holds the event syncs it, and only while they are an active
 * Leader of the project and still connected.
 */
export function canSync(
  m: { googleOwnerId: string | null },
  userId: string,
  isActiveLeader: boolean,
  connected: boolean,
): boolean {
  return Boolean(m.googleOwnerId) && m.googleOwnerId === userId && isActiveLeader && connected
}

export type EventInput = {
  id: string
  projectId: string
  title: string
  startsAt: Date
  endsAt: Date
}

export function meetingPageUrl(appUrl: string, m: { id: string; projectId: string }): string {
  return `${appUrl.replace(/\/$/, "")}/p/${m.projectId}/meetings/${m.id}`
}

function when(d: Date) {
  return { dateTime: d.toISOString(), timeZone: TIMEZONE }
}

/**
 * events.insert body: title, time, a Meet link request and a link back to Dueable.
 * No attendees, location, agenda, minutes or names. `requestId` must be unique per attempt.
 */
export function eventPayload(m: EventInput, appUrl: string, requestId: string) {
  const url = meetingPageUrl(appUrl, m)
  return {
    summary: m.title,
    start: when(m.startsAt),
    end: when(m.endsAt),
    description: `Dueable meeting: ${url}`,
    source: { title: "Dueable", url },
    conferenceData: {
      createRequest: { requestId, conferenceSolutionKey: { type: "hangoutsMeet" } },
    },
  }
}

/** events.patch body on edit: only the fields Google holds, and only when they changed. */
export function patchPayload(
  before: { title: string; startsAt: Date; endsAt: Date },
  after: { title: string; startsAt: Date; endsAt: Date },
): Record<string, unknown> | null {
  const body: Record<string, unknown> = {}
  if (before.title !== after.title) body.summary = after.title
  if (before.startsAt.getTime() !== after.startsAt.getTime()) body.start = when(after.startsAt)
  if (before.endsAt.getTime() !== after.endsAt.getTime()) body.end = when(after.endsAt)
  return Object.keys(body).length ? body : null
}

export type GoogleEvent = {
  id?: string
  htmlLink?: string
  hangoutLink?: string
  conferenceData?: {
    createRequest?: { status?: { statusCode?: string } }
    entryPoints?: { entryPointType?: string; uri?: string }[]
  }
}

/** The https Meet link from an event, or null while Google is still creating it. */
export function readMeetLink(e: GoogleEvent | null | undefined): string | null {
  const video = e?.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri
  const link = video ?? e?.hangoutLink ?? null
  return link && link.startsWith("https://") ? link : null
}

/** Calendar API URLs (primary calendar; never notify anyone; keep conference data). */
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
export function eventsUrl(eventId?: string): string {
  const base = eventId ? `${API}/${encodeURIComponent(eventId)}` : API
  return `${base}?conferenceDataVersion=1&sendUpdates=none`
}

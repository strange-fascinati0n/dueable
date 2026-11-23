// Google side effects of meeting actions. Run after the Dueable write; a Google failure never
// blocks or undoes the save. Only the owner's own calendar, only while they're an active Leader.
import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import { db } from "@/server/db"
import { meeting } from "@/server/db/schema"
import { appUrl } from "@/server/app-url"
import { deleteEvent, getEvent, insertEvent, patchEvent } from "./client"
import { isConnected } from "./queries"
import { canSync, eventPayload, patchPayload, readMeetLink } from "./service"

type MeetingRow = typeof meeting.$inferSelect

/**
 * Create the event + Meet link on the owner's calendar. Marks the owner first, so a failure
 * leaves "No Meet link yet." with a retry. Returns true once a Meet link is stored.
 */
export async function createGoogleEvent(m: MeetingRow, userId: string): Promise<boolean> {
  await db.update(meeting).set({ googleOwnerId: userId }).where(eq(meeting.id, m.id))
  const body = eventPayload(m, appUrl(), `${m.id}-${randomUUID()}`)
  const res = await insertEvent(userId, m.id, body)
  if (!res.ok || !res.data?.id) return false
  let link = readMeetLink(res.data)
  if (!link) {
    // Meet links are created asynchronously; look once more.
    const again = await getEvent(userId, m.id, res.data.id)
    if (again.ok) link = readMeetLink(again.data)
  }
  await db
    .update(meeting)
    .set({
      googleEventId: res.data.id,
      googleEventLink: res.data.htmlLink?.startsWith("https://") ? res.data.htmlLink : null,
      ...(link ? { meetingUrl: link } : {}),
    })
    .where(eq(meeting.id, m.id))
  return Boolean(link)
}

/** Owner's retry: re-read an existing event's link, or create the event if there is none. */
export async function retryGoogleLink(m: MeetingRow, userId: string): Promise<boolean> {
  if (!m.googleEventId) return createGoogleEvent(m, userId)
  const res = await getEvent(userId, m.id, m.googleEventId)
  const link = res.ok ? readMeetLink(res.data) : null
  if (!link) return false
  await db.update(meeting).set({ meetingUrl: link }).where(eq(meeting.id, m.id))
  return true
}

/** Owner edits: patch title/time on their calendar (no-op for anyone else). */
export async function syncGoogleEdit(
  before: MeetingRow,
  after: { title: string; startsAt: Date; endsAt: Date },
  userId: string,
): Promise<void> {
  if (!before.googleEventId || !canSync(before, userId, true, await isConnected(userId))) return
  const body = patchPayload(before, after)
  if (body) await patchEvent(userId, before.id, before.googleEventId, body)
}

/** Owner cancels: delete the event and its Meet link; Restore then offers "Create Meet link". */
export async function syncGoogleCancel(m: MeetingRow, userId: string): Promise<void> {
  if (!m.googleEventId || !canSync(m, userId, true, await isConnected(userId))) return
  const gone = await deleteEvent(userId, m.id, m.googleEventId)
  if (!gone) return
  await db
    .update(meeting)
    .set({ googleEventId: null, googleEventLink: null, meetingUrl: null })
    .where(eq(meeting.id, m.id))
}

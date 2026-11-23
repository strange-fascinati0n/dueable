// Pure rules for the project chat. No database or network here.
import { DELETED_NAME } from "@/features/account/service"
import { visibleLength } from "@/features/profile/service"
import { addDays, formatShortDate, manilaDay, formatWeekday } from "@/lib/format"
import type { MemberRole } from "@/server/db/schema"

export const MESSAGE_MAX = 2000
/** The counter shows from here. */
export const COUNTER_FROM = 1800
export const EDIT_WINDOW_MS = 15 * 60_000
export const RATE_LIMIT = 10
export const RATE_WINDOW_MS = 60_000
export const PAGE_SIZE = 50
/** A run of messages by one person within this gap shows the name and avatar once. */
export const GROUP_GAP_MS = 5 * 60_000
/** Poll while the chat is open and visible. */
export const POLL_MS = 5_000
/** Stop polling after this long with no typing, scrolling or new messages ("Paused. Tap to refresh."). */
export const IDLE_STOP_MS = 10 * 60_000
/** Most changed rows one poll returns (the client reloads if it hits this). */
export const POLL_LIMIT = 100

export const EMPTY_TEXT = "Say hi to your group. Everyone in this project can read this chat."
export const ARCHIVED_TEXT = "This project is archived. Chat is read-only."
export const REMOVED_OWN = "Message removed"
export const REMOVED_BY_LEADER = "Removed by a Leader"
export const RATE_LIMITED = "You're sending messages too fast. Wait a moment."
export const SEND_FAILED = "Not sent. Tap to retry."
export const TOO_LONG = "Keep messages under 2,000 characters."
export const EMPTY_MESSAGE = "Write a message first."
export const EDIT_EXPIRED = "You can only edit a message for 15 minutes."
export const MESSAGE_GONE = "That message is no longer available."
export const REMOVE_CONFIRM = "Remove this message?"

// --- Who may do what ------------------------------------------------------------------------

export type MessageRule = {
  authorId: string
  createdAt: Date
  removedAt: Date | null
}

/** Own message, not removed, within 15 minutes of sending, project not archived. */
export function canEdit(m: MessageRule, meId: string, archived: boolean, now: Date): boolean {
  if (archived || m.removedAt || m.authorId !== meId) return false
  return now.getTime() - m.createdAt.getTime() <= EDIT_WINDOW_MS
}

/** Own message any time; a Leader removes anyone's. Never on archived projects or twice. */
export function canRemove(
  m: MessageRule,
  meId: string,
  role: MemberRole | null | undefined,
  archived: boolean,
): boolean {
  if (archived || m.removedAt || !role) return false
  return m.authorId === meId || role === "leader"
}

/** Placeholder text for a removed message. */
export function removedLabel(m: { authorId: string; removedById: string | null }): string {
  return !m.removedById || m.removedById === m.authorId ? REMOVED_OWN : REMOVED_BY_LEADER
}

/** 10 messages per minute per person (all projects together). */
export function rateLimited(sentInWindow: number): boolean {
  return sentInWindow >= RATE_LIMIT
}

// --- Text: normalising, mentions, length ----------------------------------------------------

const TOKEN = /@\{([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\}/g

/** Trim, unify line breaks, drop control characters (tabs and line breaks stay). */
export function normalizeBody(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n\t]/gu, "")
    .trim()
}

/** Ids mentioned in a stored body, unique, in order. */
export function mentionIds(body: string): string[] {
  return [...new Set([...body.matchAll(TOKEN)].map((m) => m[1]))]
}

export type Picked = { id: string; name: string }

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * Composer text → stored body: each `@Name` the person picked from the list becomes `@{id}`.
 * Longest names first, so "@Ana Reyes" wins over "@Ana". A name must end at a non-letter.
 */
export function encodeMentions(text: string, picked: Picked[]): string {
  const byName = [...picked].sort((a, b) => b.name.length - a.name.length)
  let out = text
  for (const p of byName) {
    if (!p.name) continue
    const re = new RegExp(`@${escapeRe(p.name)}(?![\\p{L}\\p{N}_])`, "gu")
    out = out.replace(re, `@{${p.id}}`)
  }
  return out
}

/** Stored body → text for the edit box (`@Name`), plus the people to keep as mentions. */
export function decodeForEdit(
  body: string,
  names: Record<string, string>,
): { text: string; picked: Picked[] } {
  const picked: Picked[] = []
  const text = body.replace(TOKEN, (_, id: string) => {
    const name = names[id] ?? DELETED_NAME
    if (!picked.some((p) => p.id === id)) picked.push({ id, name })
    return `@${name}`
  })
  return { text, picked }
}

/**
 * Keep mention tokens only for allowed people (active members, plus people the message already
 * mentioned when editing); any other token becomes a plain "@".
 */
export function cleanMentions(body: string, allowed: ReadonlySet<string>): string {
  return body.replace(TOKEN, (tok, id: string) => (allowed.has(id) ? tok : "@"))
}

/** Characters as people see them (mentions count as "@Name"). */
export function shownLength(body: string, names: Record<string, string>): number {
  return visibleLength(body.replace(TOKEN, (_, id: string) => `@${names[id] ?? DELETED_NAME}`))
}

/** Bell recipients: mentioned active members, not the author, not already notified (edits). */
export function mentionRecipients(
  ids: string[],
  activeIds: ReadonlySet<string>,
  authorId: string,
  alreadyMentioned: string[] = [],
): string[] {
  const had = new Set(alreadyMentioned)
  return [...new Set(ids)].filter((id) => activeIds.has(id) && id !== authorId && !had.has(id))
}

// --- Rendering parts --------------------------------------------------------------------------

export type Segment =
  | { type: "text"; text: string }
  | { type: "link"; href: string; text: string }
  | { type: "mention"; userId: string; text: string }
  | { type: "task"; number: number; text: string }

const PARTS = new RegExp(
  [
    TOKEN.source, // 1: mention id
    String.raw`\b(https?:\/\/[^\s<>"]+)`, // 2: url
    String.raw`(?<![\p{L}\p{N}_&/#])#(\d{1,6})(?![\p{L}\p{N}_])`, // 3: task number
  ].join("|"),
  "giu",
)

/** Trailing punctuation that usually ends a sentence, not the URL. ")" only when unbalanced. */
function trimUrl(url: string): string {
  let u = url
  for (;;) {
    const last = u.at(-1)
    if (!last) return u
    if (".,;:!?'\"]}".includes(last)) {
      u = u.slice(0, -1)
      continue
    }
    if (last === ")" && (u.match(/\(/g)?.length ?? 0) < (u.match(/\)/g)?.length ?? 0)) {
      u = u.slice(0, -1)
      continue
    }
    return u
  }
}

/** Only real http(s) addresses become links. */
export function safeHref(url: string): string | null {
  try {
    const u = new URL(url)
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null
  } catch {
    return null
  }
}

/**
 * Split a stored body into text, links (http/https only), mentions (current names; deleted people
 * "@Deleted user") and `#N` task links (only tasks that exist and aren't archived).
 */
export function segments(
  body: string,
  ctx: { names: Record<string, string>; taskNumbers: ReadonlySet<number> },
): Segment[] {
  const out: Segment[] = []
  const pushText = (t: string) => {
    if (!t) return
    const prev = out.at(-1)
    if (prev?.type === "text") prev.text += t
    else out.push({ type: "text", text: t })
  }
  let i = 0
  for (const m of body.matchAll(PARTS)) {
    const start = m.index ?? 0
    pushText(body.slice(i, start))
    i = start + m[0].length
    if (m[1]) {
      out.push({ type: "mention", userId: m[1], text: `@${ctx.names[m[1]] ?? DELETED_NAME}` })
    } else if (m[2]) {
      const url = trimUrl(m[2])
      const href = safeHref(url)
      if (href) out.push({ type: "link", href, text: url })
      else pushText(url)
      pushText(m[2].slice(url.length))
    } else if (m[3]) {
      const n = Number(m[3])
      if (ctx.taskNumbers.has(n)) out.push({ type: "task", number: n, text: m[0] })
      else pushText(m[0])
    }
  }
  pushText(body.slice(i))
  return out
}

/** Task numbers a body refers to (for one "which exist?" lookup per page). */
export function taskRefs(body: string): number[] {
  const out = new Set<number>()
  for (const m of body.matchAll(PARTS)) if (m[3]) out.add(Number(m[3]))
  return [...out]
}

// --- List layout ------------------------------------------------------------------------------

/** "Today", "Yesterday", "Mon, Nov 23" (", 2025" when not this year), Manila days. */
export function dayLabel(date: Date, now: Date): string {
  const day = manilaDay(date)
  const today = manilaDay(now)
  if (day === today) return "Today"
  if (day === addDays(today, -1)) return "Yesterday"
  return `${formatWeekday(date)}, ${formatShortDate(date, now)}`
}

export type LaidOut<T> = { item: T; day: string | null; first: boolean }

/**
 * Oldest-first messages → day separators (label on the first message of each Manila day) and
 * grouping (`first` = show avatar, name and time: new author, new day or more than 5 min apart).
 */
export function layoutMessages<T extends { authorId: string; createdAt: Date }>(
  items: T[],
  now: Date,
): LaidOut<T>[] {
  let prev: T | null = null
  return items.map((item) => {
    const newDay = !prev || manilaDay(prev.createdAt) !== manilaDay(item.createdAt)
    const first =
      newDay ||
      !prev ||
      prev.authorId !== item.authorId ||
      item.createdAt.getTime() - prev.createdAt.getTime() > GROUP_GAP_MS
    prev = item
    return { item, day: newDay ? dayLabel(item.createdAt, now) : null, first }
  })
}

/** Messages that count as unread: by others, not removed, after the read marker. */
export function countUnread(
  items: { authorId: string; createdAt: Date; removedAt: Date | null }[],
  meId: string,
  lastReadAt: Date | null,
): number {
  return items.filter(
    (m) =>
      m.authorId !== meId &&
      !m.removedAt &&
      (!lastReadAt || m.createdAt.getTime() > lastReadAt.getTime()),
  ).length
}

/** Sidebar / tab badge: none at 0, "1"–"9", then "9+". */
export function chatBadge(unread: number): string | null {
  if (unread <= 0) return null
  return unread > 9 ? "9+" : String(unread)
}

/** Merge changed rows (new, edited, removed) into an oldest-first list by id. */
export function mergeMessages<T extends { id: string; createdAt: Date }>(list: T[], changed: T[]) {
  if (!changed.length) return list
  const byId = new Map(list.map((m) => [m.id, m]))
  for (const c of changed) byId.set(c.id, c)
  return [...byId.values()].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  )
}

/** Composer: what the person typed is too long, and whether Send is allowed. */
export function composerState(text: string) {
  const len = visibleLength(text)
  const trimmed = text.trim()
  return {
    length: len,
    tooLong: len > MESSAGE_MAX,
    showCounter: len >= COUNTER_FROM,
    canSend: trimmed.length > 0 && len <= MESSAGE_MAX,
  }
}

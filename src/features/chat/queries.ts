import { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm"
import { db } from "@/server/db"
import { personImage, personName } from "@/server/db/person"
import { chatMessage, chatRead, projectMember, task, user } from "@/server/db/schema"
import { mentionIds, PAGE_SIZE, POLL_LIMIT, taskRefs } from "./service"

/** A message as the client gets it. Times are epoch ms; removed messages have no body. */
export type ChatMessage = {
  id: string
  authorId: string
  authorName: string
  authorImage: string | null
  body: string | null
  createdAt: number
  editedAt: number | null
  removedAt: number | null
  removedById: string | null
}

/** Messages plus what's needed to render them: mentioned people's names and existing task numbers. */
export type ChatBatch = {
  messages: ChatMessage[]
  names: Record<string, string>
  taskNumbers: number[]
}

export type ChatPerson = { id: string; name: string; image: string | null }

const columns = {
  id: chatMessage.id,
  authorId: chatMessage.authorId,
  authorName: personName(user),
  authorImage: personImage(user),
  body: chatMessage.body,
  createdAt: chatMessage.createdAt,
  updatedAt: chatMessage.updatedAt,
  editedAt: chatMessage.editedAt,
  removedAt: chatMessage.removedAt,
  removedById: chatMessage.removedById,
}

type Row = {
  id: string
  authorId: string
  authorName: string
  authorImage: string | null
  body: string
  createdAt: Date
  updatedAt: Date
  editedAt: Date | null
  removedAt: Date | null
  removedById: string | null
}

const selectMessages = () =>
  db.select(columns).from(chatMessage).innerJoin(user, eq(user.id, chatMessage.authorId))

function toClient(r: Row): ChatMessage {
  return {
    id: r.id,
    authorId: r.authorId,
    authorName: r.authorName,
    authorImage: r.authorImage,
    // Removed text never leaves the server.
    body: r.removedAt ? null : r.body,
    createdAt: r.createdAt.getTime(),
    editedAt: r.editedAt?.getTime() ?? null,
    removedAt: r.removedAt?.getTime() ?? null,
    removedById: r.removedById,
  }
}

/** Oldest-first rows → client batch with mention names and the #N tasks that exist. */
async function hydrate(projectId: string, rows: Row[]): Promise<ChatBatch> {
  const visible = rows.filter((r) => !r.removedAt)
  const ids = [...new Set(visible.flatMap((r) => mentionIds(r.body)))]
  const numbers = [...new Set(visible.flatMap((r) => taskRefs(r.body)))]
  const [people, tasks] = await Promise.all([
    ids.length
      ? db
          .select({ id: user.id, name: personName(user) })
          .from(user)
          .where(inArray(user.id, ids))
      : Promise.resolve([]),
    numbers.length
      ? db
          .select({ number: task.number })
          .from(task)
          .where(
            and(
              eq(task.projectId, projectId),
              inArray(task.number, numbers),
              isNull(task.archivedAt),
            ),
          )
      : Promise.resolve([]),
  ])
  return {
    messages: rows.map(toClient),
    names: Object.fromEntries(people.map((p) => [p.id, p.name])),
    taskNumbers: tasks.map((t) => t.number),
  }
}

/** Latest page (50), oldest first. */
export async function getLatestPage(projectId: string): Promise<ChatBatch & { hasMore: boolean }> {
  const rows = await selectMessages()
    .where(eq(chatMessage.projectId, projectId))
    .orderBy(desc(chatMessage.createdAt), desc(chatMessage.id))
    .limit(PAGE_SIZE + 1)
  const hasMore = rows.length > PAGE_SIZE
  const page = rows.slice(0, PAGE_SIZE).reverse()
  return { ...(await hydrate(projectId, page)), hasMore }
}

/** The 50 before a cursor (createdAt, id), oldest first. */
export async function getEarlierPage(
  projectId: string,
  before: { at: Date; id: string },
): Promise<ChatBatch & { hasMore: boolean }> {
  const rows = await selectMessages()
    .where(
      and(
        eq(chatMessage.projectId, projectId),
        or(
          lt(chatMessage.createdAt, before.at),
          and(eq(chatMessage.createdAt, before.at), lt(chatMessage.id, before.id)),
        ),
      ),
    )
    .orderBy(desc(chatMessage.createdAt), desc(chatMessage.id))
    .limit(PAGE_SIZE + 1)
  const hasMore = rows.length > PAGE_SIZE
  return { ...(await hydrate(projectId, rows.slice(0, PAGE_SIZE).reverse())), hasMore }
}

/**
 * Page opened from a mention: 10 before the message and up to 200 after it (or null when the
 * message isn't in this project → the latest page is shown instead).
 */
export async function getPageAround(
  projectId: string,
  messageId: string,
): Promise<(ChatBatch & { hasMore: boolean }) | null> {
  const [target] = await db
    .select({ createdAt: chatMessage.createdAt })
    .from(chatMessage)
    .where(and(eq(chatMessage.id, messageId), eq(chatMessage.projectId, projectId)))
  if (!target) return null
  const [before, after] = await Promise.all([
    selectMessages()
      .where(and(eq(chatMessage.projectId, projectId), lt(chatMessage.createdAt, target.createdAt)))
      .orderBy(desc(chatMessage.createdAt), desc(chatMessage.id))
      .limit(11),
    selectMessages()
      .where(
        and(eq(chatMessage.projectId, projectId), gte(chatMessage.createdAt, target.createdAt)),
      )
      .orderBy(asc(chatMessage.createdAt), asc(chatMessage.id))
      .limit(200),
  ])
  const hasMore = before.length > 10
  const rows = [...before.slice(0, 10).reverse(), ...after]
  return { ...(await hydrate(projectId, rows)), hasMore }
}

/** Overlap so a row committed a moment late is never missed (the client merges by id). */
const POLL_OVERLAP_MS = 10_000

/** New, edited and removed messages since a cursor (oldest change first). */
export async function getChanges(projectId: string, afterMs: number) {
  const after = new Date(Math.max(0, afterMs - POLL_OVERLAP_MS))
  const rows = await selectMessages()
    .where(and(eq(chatMessage.projectId, projectId), gt(chatMessage.updatedAt, after)))
    .orderBy(asc(chatMessage.updatedAt))
    .limit(POLL_LIMIT)
  const cursor = rows.reduce((m, r) => Math.max(m, r.updatedAt.getTime()), afterMs)
  const batch = await hydrate(
    projectId,
    [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
  )
  return { ...batch, cursor, full: rows.length >= POLL_LIMIT }
}

/** One message with its project (for edit/remove checks). */
export async function getMessageRow(messageId: string) {
  const [row] = await db.select().from(chatMessage).where(eq(chatMessage.id, messageId))
  return row ?? null
}

/** One message for the client after a change. */
export async function getMessageBatch(projectId: string, messageId: string) {
  const rows = await selectMessages().where(eq(chatMessage.id, messageId))
  return hydrate(projectId, rows)
}

/** Active members for @ autocomplete and mention checks (name order). */
export async function listChatPeople(projectId: string): Promise<ChatPerson[]> {
  return db
    .select({ id: user.id, name: personName(user), image: personImage(user) })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(and(eq(projectMember.projectId, projectId), isNull(projectMember.removedAt)))
    .orderBy(asc(personName(user)))
}

/** Messages a person sent (any project) since a time — the rate limit. */
export async function countSentSince(userId: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(chatMessage)
    .where(and(eq(chatMessage.authorId, userId), gt(chatMessage.createdAt, since)))
  return row?.n ?? 0
}

/** Move the read marker forward (never back). */
export async function markRead(userId: string, projectId: string, at: Date = new Date()) {
  await db
    .insert(chatRead)
    .values({ userId, projectId, lastReadAt: at })
    .onConflictDoUpdate({
      target: [chatRead.userId, chatRead.projectId],
      set: { lastReadAt: sql`greatest(${chatRead.lastReadAt}, excluded.last_read_at)` },
    })
}

/**
 * Unread messages in one project: by others, not removed, after the read marker (or after joining
 * when the person never opened the chat).
 */
export async function chatUnreadCount(userId: string, projectId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(chatMessage)
    .innerJoin(
      projectMember,
      and(
        eq(projectMember.projectId, chatMessage.projectId),
        eq(projectMember.userId, userId),
        isNull(projectMember.removedAt),
      ),
    )
    .leftJoin(
      chatRead,
      and(eq(chatRead.projectId, chatMessage.projectId), eq(chatRead.userId, userId)),
    )
    .where(
      and(
        eq(chatMessage.projectId, projectId),
        ne(chatMessage.authorId, userId),
        isNull(chatMessage.removedAt),
        gt(chatMessage.createdAt, sql`coalesce(${chatRead.lastReadAt}, ${projectMember.joinedAt})`),
      ),
    )
  return row?.n ?? 0
}

/** Home: the newest message (removed ones included, text never shown) and mentioned names. */
export async function lastChatMessage(projectId: string) {
  const [row] = await db
    .select({
      authorId: chatMessage.authorId,
      authorName: personName(user),
      body: chatMessage.body,
      removedAt: chatMessage.removedAt,
      removedById: chatMessage.removedById,
    })
    .from(chatMessage)
    .innerJoin(user, eq(user.id, chatMessage.authorId))
    .where(eq(chatMessage.projectId, projectId))
    .orderBy(desc(chatMessage.createdAt), desc(chatMessage.id))
    .limit(1)
  if (!row) return { last: null, names: {} as Record<string, string> }
  const ids = row.removedAt ? [] : mentionIds(row.body)
  const people = ids.length
    ? await db
        .select({ id: user.id, name: personName(user) })
        .from(user)
        .where(inArray(user.id, ids))
    : []
  return {
    // Removed text never leaves the server.
    last: { ...row, body: row.removedAt ? "" : row.body },
    names: Object.fromEntries(people.map((p) => [p.id, p.name])),
  }
}

"use server"

import { eq } from "drizzle-orm"
import { notifyChatMention } from "@/features/notifications/notify"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { chatMessage } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import {
  type ChatBatch,
  chatUnreadCount,
  countSentSince,
  getEarlierPage,
  getMessageBatch,
  getMessageRow,
  listChatPeople,
  markRead,
} from "./queries"
import { earlierInput, editInput, messageIdInput, projectIdInput, sendInput } from "./schema"
import {
  canEdit,
  canRemove,
  cleanMentions,
  EDIT_EXPIRED,
  EMPTY_MESSAGE,
  MESSAGE_GONE,
  MESSAGE_MAX,
  mentionIds,
  mentionRecipients,
  normalizeBody,
  RATE_LIMITED,
  RATE_WINDOW_MS,
  rateLimited,
  shownLength,
  TOO_LONG,
} from "./service"

function parse<T>(
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  v: unknown,
) {
  const r = schema.safeParse(v)
  if (!r.success) throw new ActionError("Something's off with that message. Try again.")
  return r.data as T
}

/** Clean a body for this project: allowed mentions only, not empty, ≤ 2,000 shown characters. */
async function prepareBody(projectId: string, raw: string, keepMentions: string[] = []) {
  const people = await listChatPeople(projectId)
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]))
  const active = new Set(people.map((p) => p.id))
  const body = cleanMentions(normalizeBody(raw), new Set([...active, ...keepMentions]))
  if (!body) throw new ActionError(EMPTY_MESSAGE)
  if (shownLength(body, names) > MESSAGE_MAX) throw new ActionError(TOO_LONG)
  return { body, active }
}

async function loadMessage(messageId: string) {
  const m = await getMessageRow(messageId)
  if (!m) throw new ActionError(MESSAGE_GONE)
  return m
}

export async function sendMessage(input: {
  projectId: string
  body: string
}): Promise<ActionResult<ChatBatch>> {
  return runAction(async () => {
    const data = parse<{ projectId: string; body: string }>(sendInput, input)
    const ctx = await requireProjectAction(data.projectId, "chat.send")
    const now = new Date()
    const sent = await countSentSince(ctx.user.id, new Date(now.getTime() - RATE_WINDOW_MS))
    if (rateLimited(sent)) throw new ActionError(RATE_LIMITED)
    const { body, active } = await prepareBody(data.projectId, data.body)
    const mentions = mentionIds(body)
    const [row] = await db
      .insert(chatMessage)
      .values({ projectId: data.projectId, authorId: ctx.user.id, body, mentions })
      .returning({ id: chatMessage.id, createdAt: chatMessage.createdAt })
    await markRead(ctx.user.id, data.projectId, row.createdAt)
    await notifyChatMention({
      actorId: ctx.user.id,
      projectId: data.projectId,
      projectName: ctx.project.name,
      messageId: row.id,
      recipients: mentionRecipients(mentions, active, ctx.user.id),
    })
    return getMessageBatch(data.projectId, row.id)
  })
}

export async function editMessage(input: {
  messageId: string
  body: string
}): Promise<ActionResult<ChatBatch>> {
  return runAction(async () => {
    const data = parse<{ messageId: string; body: string }>(editInput, input)
    const m = await loadMessage(data.messageId)
    const ctx = await requireProjectAction(m.projectId, "chat.send")
    if (m.authorId !== ctx.user.id || m.removedAt) throw new ActionError(MESSAGE_GONE)
    if (!canEdit(m, ctx.user.id, Boolean(ctx.project.archivedAt), new Date())) {
      throw new ActionError(EDIT_EXPIRED)
    }
    // People the message already mentioned stay mentioned even if they've left since.
    const { body, active } = await prepareBody(m.projectId, data.body, m.mentions)
    const mentions = mentionIds(body)
    await db
      .update(chatMessage)
      .set({ body, mentions, editedAt: new Date() })
      .where(eq(chatMessage.id, m.id))
    await notifyChatMention({
      actorId: ctx.user.id,
      projectId: m.projectId,
      projectName: ctx.project.name,
      messageId: m.id,
      recipients: mentionRecipients(mentions, active, ctx.user.id, m.mentions),
    })
    return getMessageBatch(m.projectId, m.id)
  })
}

export async function removeMessage(input: {
  messageId: string
}): Promise<ActionResult<ChatBatch>> {
  return runAction(async () => {
    const data = parse<{ messageId: string }>(messageIdInput, input)
    const m = await loadMessage(data.messageId)
    const own = await requireProjectAction(m.projectId, "chat.send")
    const ctx =
      m.authorId === own.user.id ? own : await requireProjectAction(m.projectId, "chat.moderate")
    if (m.removedAt) throw new ActionError(MESSAGE_GONE)
    if (!canRemove(m, ctx.user.id, ctx.role, Boolean(ctx.project.archivedAt))) {
      throw new ActionError("You don't have permission to do that.")
    }
    await db
      .update(chatMessage)
      .set({ removedAt: new Date(), removedById: ctx.user.id })
      .where(eq(chatMessage.id, m.id))
    console.info("[chat] removed", m.id)
    return getMessageBatch(m.projectId, m.id)
  })
}

export async function loadEarlier(input: {
  projectId: string
  beforeMs: number
  beforeId: string
}): Promise<ActionResult<ChatBatch & { hasMore: boolean }>> {
  return runAction(async () => {
    const data = parse<{ projectId: string; beforeMs: number; beforeId: string }>(
      earlierInput,
      input,
    )
    await requireProjectAction(data.projectId, "chat.view")
    return getEarlierPage(data.projectId, { at: new Date(data.beforeMs), id: data.beforeId })
  })
}

/** Opening (or returning to) the chat marks it read. Allowed on archived projects. */
export async function markChatRead(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse<{ projectId: string }>(projectIdInput, input)
    const ctx = await requireProjectAction(data.projectId, "chat.view")
    await markRead(ctx.user.id, data.projectId)
  })
}

/** Unread count for the Chat badge (refreshed on navigation). */
export async function getChatUnread(input: { projectId: string }): Promise<ActionResult<number>> {
  return runAction(async () => {
    const data = parse<{ projectId: string }>(projectIdInput, input)
    const ctx = await requireProjectAction(data.projectId, "chat.view")
    return chatUnreadCount(ctx.user.id, data.projectId)
  })
}

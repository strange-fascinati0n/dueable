"use server"

import { env } from "@/env"
import { isReadOnly } from "@/features/maintenance/service"
import { and, eq, isNull, sql } from "drizzle-orm"
import { z } from "zod"
import type { NotificationKind } from "@/server/db/schema"
import { type ActionResult, ActionError, GENERIC_ERROR, runAction } from "@/server/action"
import { requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import { notification } from "@/server/db/schema"
import { ensureDueReminders, listNotifications, unreadCount } from "./queries"
import {
  ACCOUNT_LABEL,
  type KindTone,
  kindTone,
  notificationHref,
  notificationText,
} from "./service"

export type NotificationItem = {
  id: string
  kind: NotificationKind
  tone: KindTone
  text: string
  href: string
  /** Project name, or "Account" for account-level items. */
  projectName: string
  createdAt: Date
  read: boolean
}

const markReadInput = z.object({ id: z.uuid() })

/** The viewer's own notifications (bell panel) + unread count. */
export async function getNotifications(): Promise<
  ActionResult<{ items: NotificationItem[]; unread: number }>
> {
  return runAction(async () => {
    const me = await requireActionUser()
    const now = new Date()
    await ensureDueReminders(me.id, now)
    const [rows, unread] = await Promise.all([
      listNotifications(me.id, now),
      unreadCount(me.id, now),
    ])
    const items = rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      tone: kindTone(r.kind),
      text: notificationText(r, now),
      href: notificationHref(r),
      projectName: r.projectName ?? ACCOUNT_LABEL,
      createdAt: r.createdAt,
      read: r.readAt !== null,
    }))
    return { items, unread }
  })
}

/** Unread count for the bell (refreshed on navigation and when the panel opens). */
export async function getUnreadCount(): Promise<ActionResult<number>> {
  return runAction(async () => {
    const me = await requireActionUser()
    await ensureDueReminders(me.id)
    return unreadCount(me.id)
  })
}

export async function markRead(input: { id: string }): Promise<ActionResult<number>> {
  return runAction(async () => {
    const me = await requireActionUser()
    const r = markReadInput.safeParse(input)
    if (!r.success) throw new ActionError(GENERIC_ERROR)
    if (isReadOnly(env)) return unreadCount(me.id) // Read-only: opening still works, nothing is saved.
    const rows = await db
      .update(notification)
      .set({ readAt: sql`coalesce(${notification.readAt}, now())` })
      .where(and(eq(notification.id, r.data.id), eq(notification.userId, me.id)))
      .returning({ id: notification.id })
    if (rows.length === 0) throw new ActionError(GENERIC_ERROR)
    return unreadCount(me.id)
  })
}

export async function markAllRead(): Promise<ActionResult<number>> {
  return runAction(async () => {
    const me = await requireActionUser()
    if (isReadOnly(env)) return unreadCount(me.id)
    await db
      .update(notification)
      .set({ readAt: new Date() })
      .where(and(eq(notification.userId, me.id), isNull(notification.readAt)))
    return 0
  })
}

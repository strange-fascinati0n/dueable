"use client"

import {
  Archive,
  ArchiveRestore,
  FileDown,
  Link2,
  Loader2,
  LogOut,
  type LucideIcon,
  UserCog,
  UserMinus,
  UserPlus,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/user-avatar"
import { formatDateTime } from "@/lib/format"
import type { ActivityType } from "@/server/db/schema"
import { loadActivityLog } from "../actions"
import { LOG_EMPTY, type LogItem } from "../service"

const ICON: Partial<Record<ActivityType, LucideIcon>> = {
  role_changed: UserCog,
  member_removed: UserMinus,
  member_left: LogOut,
  member_joined: UserPlus,
  project_archived: Archive,
  project_restored: ArchiveRestore,
  project_exported: FileDown,
}

/** Newest first, 50 at a time. Each row: who, what (icon + text), when (Manila). */
export function ActivityLog({
  projectId,
  initial,
  more: initialMore,
}: {
  projectId: string
  initial: LogItem[]
  more: boolean
}) {
  const [items, setItems] = useState(initial)
  const [more, setMore] = useState(initialMore)
  const [loading, setLoading] = useState(false)

  if (!items.length) {
    return (
      <div className="rounded-xl border bg-card shadow-card">
        <EmptyState title={LOG_EMPTY} />
      </div>
    )
  }

  async function loadMore() {
    const last = items.at(-1)
    if (!last) return
    setLoading(true)
    const res = await loadActivityLog({
      projectId,
      before: { createdAt: new Date(last.createdAt).toISOString(), id: last.id },
    })
    setLoading(false)
    if (!res.ok) {
      toast.error(res.error)
      return
    }
    setItems((prev) => [...prev, ...res.data.items])
    setMore(res.data.more)
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-card">
        {items.map((e) => {
          const Icon = ICON[e.type] ?? Link2
          return (
            <li key={e.id} className="flex items-start gap-3 p-3">
              <UserAvatar name={e.actorName} image={e.actorImage} className="size-8" />
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-sm break-words">{e.sentence}</p>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Icon className="size-3.5" aria-hidden />
                    {e.label}
                  </span>
                </div>
                <time
                  dateTime={new Date(e.createdAt).toISOString()}
                  className="shrink-0 text-xs text-muted-foreground sm:text-right"
                >
                  {formatDateTime(new Date(e.createdAt))}
                </time>
              </div>
            </li>
          )
        })}
      </ul>
      {more ? (
        <Button
          variant="outline"
          className="min-h-11 self-center"
          onClick={loadMore}
          disabled={loading}
        >
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Load more
        </Button>
      ) : null}
    </div>
  )
}

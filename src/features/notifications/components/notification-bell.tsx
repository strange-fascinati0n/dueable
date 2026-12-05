"use client"

import {
  AlarmClock,
  AtSign,
  Bell,
  CircleCheck,
  Gauge,
  Inbox,
  KeyRound,
  RotateCcw,
  TriangleAlert,
  UserPlus,
  Video,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { useShell } from "@/components/shell/shell-context"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { useIsMobile } from "@/hooks/use-mobile"
import { formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  getNotifications,
  getUnreadCount,
  markAllRead,
  markRead,
  type NotificationItem,
} from "../actions"
import { badgeLabel, bellLabel, groupByDay, type KindTone } from "../service"

const ICON: Record<KindTone, LucideIcon> = {
  soon: AlarmClock,
  overdue: TriangleAlert,
  assigned: UserPlus,
  received: Inbox,
  approved: CircleCheck,
  revise: RotateCcw,
  meeting: Video,
  mention: AtSign,
  signIn: KeyRound,
  risk: Gauge,
}

/** null = loading. */
type PanelState = { items: NotificationItem[] } | { error: true } | null

/** Top-bar bell: popover on desktop, bottom sheet on phones. One trigger either way. */
export function NotificationBell() {
  const { unread: serverUnread, notificationsOpen: open, setNotificationsOpen } = useShell()
  const isMobile = useIsMobile()
  const pathname = usePathname()
  const [unread, setUnread] = useState(serverUnread)
  const [prevServerUnread, setPrevServerUnread] = useState(serverUnread)
  if (serverUnread !== prevServerUnread) {
    setPrevServerUnread(serverUnread)
    setUnread(serverUnread)
  }
  const [state, setState] = useState<PanelState>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setState(null)
  }

  // Refresh the count on client navigation (layouts don't re-render). No polling.
  const firstPath = useRef(true)
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false
      return
    }
    let alive = true
    void getUnreadCount().then((r) => {
      if (alive && r.ok) setUnread(r.data)
    })
    return () => {
      alive = false
    }
  }, [pathname])

  // Load the list whenever the panel opens (or Try again).
  useEffect(() => {
    if (!open) return
    let alive = true
    getNotifications()
      .then((r) => {
        if (!alive) return
        if (r.ok) {
          setState({ items: r.data.items })
          setUnread(r.data.unread)
        } else setState({ error: true })
      })
      .catch(() => alive && setState({ error: true }))
    return () => {
      alive = false
    }
  }, [open, reloadKey])

  const items = state && "items" in state ? state.items : null

  function openItem(item: NotificationItem) {
    setNotificationsOpen(false)
    if (item.read) return
    setState((s) =>
      s && "items" in s
        ? { items: s.items.map((i) => (i.id === item.id ? { ...i, read: true } : i)) }
        : s,
    )
    setUnread((n) => Math.max(0, n - 1))
    void markRead({ id: item.id }).then((r) => {
      if (r.ok) setUnread(r.data)
    })
  }

  function readAll() {
    setState((s) => (s && "items" in s ? { items: s.items.map((i) => ({ ...i, read: true })) } : s))
    setUnread(0)
    void markAllRead()
  }

  function retry() {
    setState(null)
    setReloadKey((k) => k + 1)
  }

  const badge = badgeLabel(unread)
  const trigger = (
    <Button
      variant="ghost"
      size="icon"
      className="relative shrink-0"
      aria-label={bellLabel(unread)}
    >
      <Bell className="size-5" strokeWidth={1.5} aria-hidden />
      {badge ? (
        <span
          aria-hidden
          className="tabular absolute top-0.5 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] leading-none font-semibold text-primary-foreground"
        >
          {badge}
        </span>
      ) : null}
    </Button>
  )
  const hasUnread = Boolean(items?.some((i) => !i.read))
  const markAllButton = hasUnread ? (
    <Button variant="ghost" size="sm" className="shrink-0 text-primary" onClick={readAll}>
      Mark all as read
    </Button>
  ) : null
  const body = <PanelBody state={state} onRetry={retry} onOpenItem={openItem} />

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setNotificationsOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          className="pb-safe h-[85dvh] gap-0 rounded-t-xl"
          aria-describedby={undefined}
        >
          <div className="flex min-h-14 items-center gap-2 border-b py-2 pr-12 pl-4">
            <SheetTitle className="flex-1">Notifications</SheetTitle>
            {markAllButton}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
        </SheetContent>
      </Sheet>
    )
  }
  return (
    <Popover open={open} onOpenChange={setNotificationsOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[380px] max-w-[calc(100vw-2rem)] gap-0 p-0"
        // Opened from the command bar, the dialog hands focus back to its trigger: don't treat
        // that as dismissal. Outside clicks and Esc still close.
        onFocusOutside={(e) => e.preventDefault()}
      >
        <div className="flex min-h-12 items-center gap-2 border-b py-1.5 pr-2 pl-4">
          <h2 className="flex-1 font-heading text-base font-medium">Notifications</h2>
          {markAllButton}
        </div>
        <div className="max-h-[min(70dvh,560px)] overflow-y-auto overscroll-contain">{body}</div>
      </PopoverContent>
    </Popover>
  )
}

function PanelBody({
  state,
  onRetry,
  onOpenItem,
}: {
  state: PanelState
  onRetry: () => void
  onOpenItem: (item: NotificationItem) => void
}) {
  if (state === null) {
    return (
      <div className="flex flex-col gap-3 p-4" aria-busy="true" aria-label="Loading notifications">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-5 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    )
  }
  if ("error" in state) {
    return (
      <div className="flex flex-col items-start gap-3 p-4 text-sm" role="alert">
        <p>Couldn&apos;t load notifications. Try again.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  }
  if (state.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
        <Bell className="size-6" strokeWidth={1.5} aria-hidden />
        <p>You&apos;re all caught up.</p>
      </div>
    )
  }
  const now = new Date()
  return (
    <div className="flex flex-col pb-2">
      {groupByDay(state.items, now).map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">{g.label}</h3>
          <ul className="flex flex-col px-2">
            {g.items.map((item) => (
              <li key={item.id}>
                <Row item={item} now={now} onOpen={() => onOpenItem(item)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Row({ item, now, onOpen }: { item: NotificationItem; now: Date; onOpen: () => void }) {
  const Icon = ICON[item.tone]
  return (
    <Link
      href={item.href}
      onClick={onOpen}
      title={item.text}
      className="flex min-h-11 items-start gap-2 rounded-md px-2 py-2.5 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <span className="flex h-5 w-2 shrink-0 items-center" aria-hidden>
        {item.read ? null : <span className="size-2 rounded-full bg-primary" />}
      </span>
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          item.tone === "overdue" || item.tone === "risk" ? "text-danger" : "text-muted-foreground",
        )}
        aria-hidden
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          className={cn(
            "text-sm break-words",
            item.kind === "new_sign_in" || item.kind === "risk_high"
              ? "line-clamp-3"
              : "line-clamp-2",
            item.read ? "text-muted-foreground" : "font-medium text-foreground",
          )}
        >
          {item.read ? null : <span className="sr-only">Unread: </span>}
          {item.text}
        </span>
        <span className="flex min-w-0 gap-1 text-xs text-muted-foreground">
          <span className="truncate">{item.projectName}</span>
          <span className="shrink-0">· {formatRelative(item.createdAt, now)}</span>
        </span>
      </span>
    </Link>
  )
}

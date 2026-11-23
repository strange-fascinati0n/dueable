"use client"

import {
  BarChart3,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Home,
  LayoutList,
  LogOut,
  Menu,
  MessagesSquare,
  Settings,
  Shield,
  ShieldCheck,
  UserRound,
  Users,
  Video,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { getChatUnread } from "@/features/chat/actions"
import { chatBadge } from "@/features/chat/service"
import { useSignOut } from "@/components/profile-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { can, type ProjectRole } from "@/server/permissions"
import { useTheme } from "next-themes"
import { SwitcherList } from "./project-switcher"
import { useShell } from "./shell-context"

type Item = {
  href: string
  label: string
  icon: typeof Home
  exact?: boolean
  /** Chat: unread badge. */
  badge?: string | null
}

/** Reports: Leaders and Advisers only (mirrors report.view). */
const canSeeReports = (role: string) => can(role as ProjectRole, "report.view")

/**
 * Chat badge for the current project: from the server render, refreshed on client navigation
 * (layouts don't re-render). No polling outside the chat.
 */
function useChatBadgeRefresh() {
  const { project, chatUnread, setChatUnread } = useShell()
  const pathname = usePathname()
  const projectId = project?.id
  const firstPath = useRef(true)
  useEffect(() => {
    if (firstPath.current) {
      firstPath.current = false
      return
    }
    if (!projectId || pathname.startsWith(`/p/${projectId}/chat`)) return
    let alive = true
    void getChatUnread({ projectId })
      .then((r) => {
        if (alive && r.ok) setChatUnread(r.data)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [pathname, projectId, setChatUnread])
  return chatBadge(chatUnread)
}

function useProjectNav(badge: string | null) {
  const { project } = useShell()
  if (!project) return { main: [] as Item[], settings: null as Item | null }
  const base = `/p/${project.id}`
  const main: Item[] = [
    { href: base, label: "Home", icon: Home, exact: true },
    { href: `${base}/tasks`, label: "Tasks", icon: LayoutList },
    { href: `${base}/calendar`, label: "Calendar", icon: CalendarDays },
    { href: `${base}/chat`, label: "Chat", icon: MessagesSquare, badge },
    { href: `${base}/meetings`, label: "Meetings", icon: Video },
    { href: `${base}/submissions`, label: "Submissions", icon: ClipboardCheck },
    { href: `${base}/members`, label: "Members", icon: Users },
    { href: `${base}/insights`, label: "Insights", icon: BarChart3 },
  ]
  if (canSeeReports(project.role)) {
    main.push({ href: `${base}/reports`, label: "Reports", icon: FileText })
  }
  const settings =
    project.role === "leader"
      ? { href: `${base}/settings`, label: "Settings", icon: Settings }
      : null
  return { main, settings }
}

function Badge({ label, className }: { label: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "tabular inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground",
        className,
      )}
    >
      {label}
    </span>
  )
}

/** "Chat, 3 unread" for screen readers. */
const withUnread = (label: string, badge?: string | null) =>
  badge ? `${label}, ${badge} unread` : undefined

function isActive(pathname: string, item: Item) {
  return item.exact
    ? pathname === item.href
    : pathname === item.href || pathname.startsWith(`${item.href}/`)
}

function NavLink({ item }: { item: Item }) {
  const pathname = usePathname()
  const active = isActive(pathname, item)
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={withUnread(item.label, item.badge)}
      className={cn(
        "flex h-9 items-center gap-3 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground",
        active && "bg-accent text-foreground",
      )}
    >
      <Icon className="size-5" strokeWidth={1.5} aria-hidden />
      <span className="flex-1">{item.label}</span>
      {item.badge ? <Badge label={item.badge} /> : null}
    </Link>
  )
}

export function SidebarNav() {
  const { chatUnread } = useShell()
  const { main, settings } = useProjectNav(chatBadge(chatUnread))
  return (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Project">
      {main.map((i) => (
        <NavLink key={i.href} item={i} />
      ))}
      <div className="flex-1" />
      {settings ? <NavLink item={settings} /> : null}
    </nav>
  )
}

/** Phone bottom tab bar: Home · Tasks · Chat · More (Submit is the More sheet's first row). */
export function BottomTabs() {
  // Mounted once per project page (hidden on desktop by CSS), so the refresh lives here.
  const badge = useChatBadgeRefresh()
  const { project, projects, user, setJoinOpen } = useShell()
  const pathname = usePathname()
  const signOut = useSignOut()
  const { theme, setTheme } = useTheme()
  const [moreOpen, setMoreOpen] = useState(false)
  if (!project) return null
  const base = `/p/${project.id}`
  const tabs: Item[] = [
    { href: base, label: "Home", icon: Home, exact: true },
    { href: `${base}/tasks`, label: "Tasks", icon: LayoutList },
    { href: `${base}/chat`, label: "Chat", icon: MessagesSquare, badge },
  ]
  const moreActive =
    pathname.startsWith(`${base}/submissions`) ||
    pathname.startsWith(`${base}/calendar`) ||
    pathname.startsWith(`${base}/meetings`) ||
    pathname.startsWith(`${base}/members`) ||
    pathname.startsWith(`${base}/insights`) ||
    pathname.startsWith(`${base}/reports`) ||
    pathname.startsWith(`${base}/settings`)
  const rowCls = "flex min-h-11 items-center gap-3 rounded-md px-2 text-left hover:bg-accent"

  return (
    <nav
      aria-label="Project"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur md:hidden"
    >
      <div className="grid grid-cols-4">
        {tabs.map((t) => {
          const active = isActive(pathname, t)
          const Icon = t.icon
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              aria-label={withUnread(t.label, t.badge)}
              className={cn(
                "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground",
                active && "text-primary",
              )}
            >
              <span className="relative">
                <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                {t.badge ? (
                  <Badge
                    label={t.badge}
                    className="absolute -top-1.5 left-3 ring-2 ring-background"
                  />
                ) : null}
              </span>
              {t.label}
            </Link>
          )
        })}
        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger
            className={cn(
              "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground",
              moreActive && "text-primary",
            )}
          >
            <Menu className="size-5" strokeWidth={1.5} aria-hidden />
            More
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="pb-safe max-h-[85dvh] overflow-y-auto rounded-t-xl"
          >
            <SheetHeader>
              <SheetTitle className="truncate">{user.name}</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col px-2 pb-4" onClick={() => setMoreOpen(false)}>
              <Link href={`${base}/submissions`} className={rowCls}>
                <ClipboardCheck className="size-5" strokeWidth={1.5} aria-hidden /> Submit
              </Link>
              <Link href={`${base}/calendar`} className={rowCls}>
                <CalendarDays className="size-5" strokeWidth={1.5} aria-hidden /> Calendar
              </Link>
              <Link href={`${base}/meetings`} className={rowCls}>
                <Video className="size-5" strokeWidth={1.5} aria-hidden /> Meetings
              </Link>
              <Link href={`${base}/members`} className={rowCls}>
                <Users className="size-5" strokeWidth={1.5} aria-hidden /> Members
              </Link>
              <Link href={`${base}/insights`} className={rowCls}>
                <BarChart3 className="size-5" strokeWidth={1.5} aria-hidden /> Insights
              </Link>
              {canSeeReports(project.role) ? (
                <Link href={`${base}/reports`} className={rowCls}>
                  <FileText className="size-5" strokeWidth={1.5} aria-hidden /> Reports
                </Link>
              ) : null}
              {project.role === "leader" ? (
                <Link href={`${base}/settings`} className={rowCls}>
                  <Settings className="size-5" strokeWidth={1.5} aria-hidden /> Settings
                </Link>
              ) : null}
            </div>
            <p className="px-4 text-xs font-medium text-muted-foreground">Switch project</p>
            <div onClick={() => setMoreOpen(false)}>
              <SwitcherList
                currentId={project.id}
                projects={projects}
                onJoin={user.isDemo ? undefined : () => setJoinOpen(true)}
              />
            </div>
            <div className="flex flex-col gap-2 px-4 pb-2">
              <p className="text-xs font-medium text-muted-foreground">Theme</p>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
                role="radiogroup"
                aria-label="Theme"
              >
                {(["light", "dark", "system"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={theme === t}
                    onClick={() => setTheme(t)}
                    className={cn(
                      "h-10 rounded-md text-sm capitalize",
                      theme === t ? "bg-card font-medium shadow-card" : "text-muted-foreground",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col px-2 pb-4">
              <Link href="/privacy" className={rowCls}>
                <Shield className="size-5" strokeWidth={1.5} aria-hidden /> Privacy Notice
              </Link>
              {user.isAdmin ? (
                <Link href="/admin/users" className={rowCls}>
                  <ShieldCheck className="size-5" strokeWidth={1.5} aria-hidden /> Admin
                </Link>
              ) : null}
              <Link href="/account" className={rowCls}>
                <UserRound className="size-5" strokeWidth={1.5} aria-hidden /> Account
              </Link>
              <button type="button" onClick={() => void signOut()} className={rowCls}>
                <LogOut className="size-5" strokeWidth={1.5} aria-hidden /> Sign out
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  )
}

"use client"

import {
  BarChart3,
  Briefcase,
  CalendarDays,
  Home,
  LogOut,
  Menu,
  MessagesSquare,
  Send,
  Shield,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { getChatUnread } from "@/features/chat/actions"
import { chatBadge } from "@/features/chat/service"
import { useSignOut } from "@/components/profile-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { useTheme } from "next-themes"
import {
  type Area,
  AREA_LABEL,
  areaHref,
  locate,
  MORE_AREAS,
  PHONE_BAR_AREAS,
  SIDEBAR_AREAS,
} from "./nav-model"
import { SwitcherList } from "./project-switcher"
import { useShell } from "./shell-context"

export const AREA_ICON: Record<Area, typeof Home> = {
  home: Home,
  work: Briefcase,
  calendar: CalendarDays,
  chat: MessagesSquare,
  insights: BarChart3,
  team: Users,
}

/**
 * Chat badge for the current project: from the server render, refreshed on client navigation
 * (layouts do not re-render). No polling outside the chat.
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

export function SidebarNav() {
  const { project, chatUnread } = useShell()
  const pathname = usePathname()
  if (!project) return null
  const current = locate(pathname).area
  const badge = chatBadge(chatUnread)
  return (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Project">
      {SIDEBAR_AREAS.map((area) => {
        const Icon = AREA_ICON[area]
        const active = area === current
        const label = AREA_LABEL[area]
        const b = area === "chat" ? badge : null
        return (
          <Link
            key={area}
            href={areaHref(project.id, area)}
            aria-current={active ? "page" : undefined}
            aria-label={withUnread(label, b)}
            className={cn(
              "flex h-9 items-center gap-3 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground",
              active && "bg-accent text-foreground",
            )}
          >
            <Icon className="size-5" strokeWidth={1.5} aria-hidden />
            <span className="flex-1">{label}</span>
            {b ? <Badge label={b} /> : null}
          </Link>
        )
      })}
    </nav>
  )
}

/** Phone bottom tab bar: Home · Work · Chat · More (Calendar, Insights, Team live in More). */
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
  const current = locate(pathname).area
  const moreActive = MORE_AREAS.includes(current)
  const rowCls = "flex min-h-11 items-center gap-3 rounded-md px-2 text-left hover:bg-accent"

  return (
    <nav
      aria-label="Project"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur md:hidden"
    >
      <div className="grid grid-cols-4">
        {PHONE_BAR_AREAS.map((area) => {
          const active = area === current
          const Icon = AREA_ICON[area]
          const label = AREA_LABEL[area]
          const b = area === "chat" ? badge : null
          return (
            <Link
              key={area}
              href={areaHref(project.id, area)}
              aria-current={active ? "page" : undefined}
              aria-label={withUnread(label, b)}
              className={cn(
                "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground",
                active && "text-primary",
              )}
            >
              <span className="relative">
                <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                {b ? (
                  <Badge label={b} className="absolute -top-1.5 left-3 ring-2 ring-background" />
                ) : null}
              </span>
              {label}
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
              {MORE_AREAS.map((area) => {
                const Icon = AREA_ICON[area]
                return (
                  <Link
                    key={area}
                    href={areaHref(project.id, area)}
                    aria-current={area === current ? "page" : undefined}
                    className={cn(rowCls, area === current && "bg-accent")}
                  >
                    <Icon className="size-5" strokeWidth={1.5} aria-hidden /> {AREA_LABEL[area]}
                  </Link>
                )
              })}
              {project.submitHref && !project.archived ? (
                <Link href={`${base}${project.submitHref}`} className={rowCls}>
                  <Send className="size-5" strokeWidth={1.5} aria-hidden /> Submit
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

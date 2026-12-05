import { Archive } from "lucide-react"
import Link from "next/link"
import { Logo } from "@/components/logo"
import { ProfileMenu } from "@/components/profile-menu"
import { JoinCodeDialog } from "@/features/projects/components/join-code-dialog"
import { cn } from "@/lib/utils"
import { DemoBanner } from "./demo-banner"
import { BottomTabs, SidebarNav } from "./nav"
import { MobileProjectSwitcher, ProjectSwitcher } from "./project-switcher"
import { type ShellData, ShellProvider } from "./shell-context"
import {
  AskBubbleSpacer,
  AssistantSlot,
  ShellExtras,
  TopBarBell,
  TopBarSearch,
} from "./shell-slots"

/**
 * Signed-in app shell. With a project: slim left sidebar (switcher + nav) on desktop, top bar with
 * project name + search + avatar and a bottom tab bar on phones. Without a project: top bar only.
 */
export function AppShell({
  data,
  banner,
  children,
}: {
  data: ShellData
  banner?: React.ReactNode
  children: React.ReactNode
}) {
  const hasProject = Boolean(data.project)
  return (
    <ShellProvider data={data}>
      <div className="flex min-h-dvh">
        {hasProject ? (
          <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-4 border-r bg-sidebar p-3 md:flex">
            <Link href="/projects" className="px-2 pt-1" aria-label="All projects">
              <Logo />
            </Link>
            <ProjectSwitcher />
            <SidebarNav />
          </aside>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          {data.user.isDemo ? <DemoBanner /> : null}
          <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
            <div className="mx-auto flex h-14 w-full max-w-[1280px] items-center gap-2 px-4">
              {hasProject ? (
                <div className="flex min-w-0 flex-1 md:hidden">
                  <MobileProjectSwitcher />
                </div>
              ) : (
                <Link href="/projects" className="flex-1" aria-label="All projects">
                  <Logo />
                </Link>
              )}
              <div className="hidden flex-1 md:flex">
                <TopBarSearch />
              </div>
              <div className="md:hidden">
                <TopBarSearch compact />
              </div>
              <TopBarBell />
              <ProfileMenu user={data.user} />
            </div>
          </header>
          {banner}
          <main
            className={cn(
              "mx-auto w-full max-w-[1280px] flex-1 px-4 py-6",
              hasProject && "pb-24 md:pb-6",
            )}
          >
            {children}
            <AskBubbleSpacer />
          </main>
        </div>
      </div>
      <BottomTabs />
      <AssistantSlot />
      <JoinCodeDialog />
      <ShellExtras />
    </ShellProvider>
  )
}

export function ArchivedBanner({ action }: { action?: React.ReactNode }) {
  return (
    <div className="border-b bg-muted" data-banner>
      <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center gap-3 px-4 py-2 text-sm">
        <Archive className="size-4 text-muted-foreground" aria-hidden />
        <span className="flex-1">This project is archived.</span>
        {action}
      </div>
    </div>
  )
}

"use client"

import { Check, ChevronsUpDown, FolderOpen, LogIn, Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { RolePill } from "@/components/role-pill"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useShell } from "./shell-context"

/** Desktop: dropdown under the current project name. */
export function ProjectSwitcher() {
  const { project, projects, setJoinOpen, user } = useShell()
  const router = useRouter()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-auto w-full justify-between gap-2 px-2 py-2 text-left">
          <span className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-semibold" title={project?.name ?? "Your projects"}>
              {project?.name ?? "Your projects"}
            </span>
            {project ? <RolePill role={project.role} className="self-start" /> : null}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {projects.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => router.push(`/p/${p.id}`)} className="gap-2">
            <Check className={p.id === project?.id ? "size-4" : "size-4 opacity-0"} aria-hidden />
            <span className="min-w-0 flex-1 truncate" title={p.name}>
              {p.name}
            </span>
            <RolePill role={p.role} />
          </DropdownMenuItem>
        ))}
        {projects.length ? <DropdownMenuSeparator /> : null}
        {/* The shared demo account stays inside the demo project. */}
        {user.isDemo ? null : (
          <>
            <DropdownMenuItem asChild>
              <Link href="/projects/new">
                <Plus className="size-4" aria-hidden /> New project
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setJoinOpen(true)}>
              <LogIn className="size-4" aria-hidden /> Join with code
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem asChild>
          <Link href="/projects">
            <FolderOpen className="size-4" aria-hidden /> All projects
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Phone: project name in the top bar → bottom sheet. */
export function MobileProjectSwitcher() {
  const { project, projects, setJoinOpen, user } = useShell()
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" className="min-w-0 justify-start gap-1 px-2 font-semibold">
          <span className="truncate" title={project?.name}>
            {project?.name ?? "Your projects"}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="pb-safe max-h-[80dvh] rounded-t-xl">
        <SheetHeader>
          <SheetTitle>Switch project</SheetTitle>
        </SheetHeader>
        <SwitcherList
          currentId={project?.id}
          projects={projects}
          onJoin={user.isDemo ? undefined : () => setJoinOpen(true)}
        />
      </SheetContent>
    </Sheet>
  )
}

export function SwitcherList({
  currentId,
  projects,
  onJoin,
}: {
  currentId?: string
  projects: { id: string; name: string; role: "leader" | "member" | "adviser" }[]
  /** Omitted for the shared demo account: no "New project" / "Join with code". */
  onJoin?: () => void
}) {
  return (
    <nav className="flex flex-col overflow-y-auto px-2 pb-4">
      {projects.map((p) => (
        <Link
          key={p.id}
          href={`/p/${p.id}`}
          className="flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-accent"
          aria-current={p.id === currentId ? "page" : undefined}
        >
          <Check className={p.id === currentId ? "size-4" : "size-4 opacity-0"} aria-hidden />
          <span className="min-w-0 flex-1 truncate" title={p.name}>
            {p.name}
          </span>
          <RolePill role={p.role} />
        </Link>
      ))}
      <div className="my-2 border-t" />
      {onJoin ? (
        <>
          <Link
            href="/projects/new"
            className="flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-accent"
          >
            <Plus className="size-4" aria-hidden /> New project
          </Link>
          <button
            type="button"
            onClick={onJoin}
            className="flex min-h-11 items-center gap-2 rounded-md px-2 text-left hover:bg-accent"
          >
            <LogIn className="size-4" aria-hidden /> Join with code
          </button>
        </>
      ) : null}
      <Link
        href="/projects"
        className="flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-accent"
      >
        <FolderOpen className="size-4" aria-hidden /> All projects
      </Link>
    </nav>
  )
}

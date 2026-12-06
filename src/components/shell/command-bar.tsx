"use client"

import {
  FileDown,
  LayoutList,
  Bell,
  CalendarPlus,
  CircleDashed,
  FilePlus,
  Flag,
  FolderOpen,
  GanttChart,
  ListTodo,
  LogIn,
  Plus,
  Search,
  Star,
  Sparkles,
  SunMoon,
} from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTheme } from "next-themes"
import { useEffect, useState, useSyncExternalStore } from "react"
import { downloadPdf, DOWNLOAD_PDF } from "@/components/download-pdf"
import { RolePill } from "@/components/role-pill"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { searchProject, type SearchResults } from "@/features/home/actions"
import { hasPdf } from "@/lib/pdf-tip"
import { cn } from "@/lib/utils"
import { AREA_ICON } from "./area-icons"
import { goToItems } from "./nav-model"
import { useShell } from "./shell-context"

const isMacLike = () => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

function useShortcutLabel() {
  return useSyncExternalStore(
    () => () => {},
    () => (isMacLike() ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  )
}

/** Top-bar search button (desktop) / icon (phone). */
export function SearchButton({ compact }: { compact?: boolean }) {
  const { setCommandOpen } = useShell()
  const label = useShortcutLabel()
  if (compact) {
    return (
      <Button variant="ghost" size="icon" aria-label="Search" onClick={() => setCommandOpen(true)}>
        <Search className="size-5" strokeWidth={1.5} aria-hidden />
      </Button>
    )
  }
  return (
    <button
      type="button"
      onClick={() => setCommandOpen(true)}
      className="flex h-9 w-full max-w-sm items-center gap-2 rounded-md border bg-card px-3 text-sm text-muted-foreground shadow-card hover:bg-accent"
    >
      <Search className="size-4" aria-hidden />
      <span className="flex-1 text-left">Search…</span>
      <kbd className="rounded border bg-muted px-1.5 font-sans text-xs">{label}</kbd>
    </button>
  )
}

export function CommandBar() {
  const {
    commandOpen: open,
    setCommandOpen: setOpen,
    project,
    projects,
    setJoinOpen,
    setNotificationsOpen,
    user,
    assistant,
    askAssistant,
  } = useShell()
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams()
  const { resolvedTheme, setTheme } = useTheme()
  const [q, setQ] = useState("")
  const [results, setResults] = useState<SearchResults>({ tasks: [], deliverables: [] })

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen(!open)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, setOpen])

  useEffect(() => {
    if (!project || !q.trim()) return
    const projectId = project.id
    const h = setTimeout(async () => {
      const res = await searchProject({ projectId, q })
      if (res.ok) setResults(res.data)
    }, 150)
    return () => clearTimeout(h)
  }, [q, project])

  const go = (href: string) => {
    setOpen(false)
    setQ("")
    router.push(href)
  }
  const base = project ? `/p/${project.id}` : null
  const goItems = project ? goToItems(project.id, project.role, { assistant }) : []
  const role = project?.role
  const writable = project && !project.archived
  const query = q.trim()
  const shown = query ? results : { tasks: [], deliverables: [] }
  const overview = projects.some((p) => p.role === "leader" || p.role === "adviser")
  const pdf = hasPdf(pathname, search, role)

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) setQ("")
      }}
      title="Search"
      description="Go to a page, run an action or find a task"
      className={cn("max-sm:top-0 max-sm:h-dvh max-sm:max-w-full max-sm:rounded-none!")}
    >
      {/* cmdk needs its <Command> root around the input and list. */}
      <Command className="max-sm:h-full">
        <CommandInput placeholder="Search…" value={q} onValueChange={setQ} />
        <CommandList className="max-sm:max-h-none max-sm:flex-1">
          {/* With the assistant on, the "Ask Dueable" item stands in for "No results". */}
          {base && assistant ? null : (
            <CommandEmpty>No results for &ldquo;{query}&rdquo;.</CommandEmpty>
          )}
          <CommandGroup heading="Go to">
            {base ? (
              <>
                {goItems.map((it) => {
                  const Icon = AREA_ICON[it.area]
                  return (
                    <CommandItem
                      key={it.href + it.label}
                      value={it.label}
                      keywords={it.keywords}
                      onSelect={() => go(it.href)}
                    >
                      <Icon aria-hidden /> {it.label}
                    </CommandItem>
                  )
                })}
                <CommandItem onSelect={() => go("/projects")}>
                  <FolderOpen aria-hidden /> Your projects
                </CommandItem>
              </>
            ) : null}
            {overview ? (
              <CommandItem
                keywords={["overview", "all projects", "health", "schools"]}
                onSelect={() => go("/projects?view=overview")}
              >
                <LayoutList aria-hidden /> Your projects › Overview
              </CommandItem>
            ) : null}
            <CommandItem
              onSelect={() => {
                setOpen(false)
                setQ("")
                setNotificationsOpen(true)
              }}
            >
              <Bell aria-hidden /> Notifications
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Actions">
            {base && writable && (role === "leader" || role === "member") ? (
              <CommandItem onSelect={() => go(`${base}/tasks?new=1`)}>
                <Plus aria-hidden /> New task
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem onSelect={() => go(`${base}/submissions?new=1`)}>
                <Plus aria-hidden /> New deliverable
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem onSelect={() => go(`${base}/calendar?view=timeline&new=phase`)}>
                <GanttChart aria-hidden /> Add phase
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" && !project?.openRound ? (
              <CommandItem onSelect={() => go(`${base}/insights?new=round`)}>
                <Star aria-hidden /> Start peer evaluation
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem
                keywords={["schedule", "meeting", "poll", "free", "busy"]}
                onSelect={() => go(`${base}/meetings/propose`)}
              >
                <CircleDashed aria-hidden /> Propose meeting times
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem
                keywords={["schedule", "meeting"]}
                onSelect={() => go(`${base}/meetings/new`)}
              >
                <CalendarPlus aria-hidden /> Set official meeting
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem onSelect={() => go(`${base}/reports/new`)}>
                <FilePlus aria-hidden /> New report
              </CommandItem>
            ) : null}
            {base && writable && role === "leader" ? (
              <CommandItem
                keywords={["report", "weekly", "AI", "summary"]}
                onSelect={() => go(`${base}/reports?generate=1`)}
              >
                <Sparkles aria-hidden /> Generate progress report
              </CommandItem>
            ) : null}
            {user.isDemo ? null : (
              <CommandItem
                onSelect={() => {
                  setOpen(false)
                  setJoinOpen(true)
                }}
              >
                <LogIn aria-hidden /> Join with code
              </CommandItem>
            )}
            {pdf ? (
              <CommandItem
                keywords={["print", "pdf", "save", "export"]}
                onSelect={() => {
                  setOpen(false)
                  setQ("")
                  // After the dialog closes, so it isn't on the page.
                  window.setTimeout(downloadPdf, 200)
                }}
              >
                <FileDown aria-hidden /> {DOWNLOAD_PDF}
              </CommandItem>
            ) : null}
            <CommandItem
              onSelect={() => {
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
                setOpen(false)
              }}
            >
              <SunMoon aria-hidden /> Switch theme
            </CommandItem>
          </CommandGroup>
          {base && shown.tasks.length ? (
            <CommandGroup heading="Tasks">
              {shown.tasks.map((t) => (
                <CommandItem
                  key={t.number}
                  value={`task ${t.number} ${t.title}`}
                  onSelect={() => go(`${base}/tasks?task=${t.number}`)}
                >
                  <ListTodo aria-hidden />
                  <span className="tabular text-muted-foreground">#{t.number}</span>
                  <span className="truncate">{t.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {base && shown.deliverables.length ? (
            <CommandGroup heading="Deliverables">
              {shown.deliverables.map((d) => (
                <CommandItem
                  key={d.id}
                  value={`deliverable ${d.title}`}
                  onSelect={() => go(`${base}/submissions/${d.id}`)}
                >
                  <Flag aria-hidden />
                  <span className="truncate">{d.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {projects.length ? (
            <CommandGroup heading="Projects">
              {projects.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`project ${p.name}`}
                  onSelect={() => go(`/p/${p.id}`)}
                >
                  <FolderOpen aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <RolePill role={p.role} />
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {base && assistant && query ? (
            <CommandGroup heading="Ask" forceMount>
              <CommandItem
                forceMount
                value={`ask-dueable ${query}`}
                onSelect={() => {
                  setOpen(false)
                  setQ("")
                  askAssistant(query.slice(0, 500))
                }}
              >
                <Sparkles aria-hidden />
                <span className="truncate">Ask Dueable: &ldquo;{query}&rdquo;</span>
              </CommandItem>
            </CommandGroup>
          ) : null}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

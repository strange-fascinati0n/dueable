"use client"

import {
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  DragOverlay,
  KeyboardSensor,
  type KeyboardCoordinateGetter,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { ArrowDown, ArrowUp, Check, Columns3, List, Plus, Search } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useOptimistic, useState, useTransition } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/empty-state"
import { AreaHeader } from "@/components/shell/area-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import type { MemberRole, TaskStatus } from "@/server/db/schema"
import { moveTask } from "../actions"
import type { TaskCard } from "../queries"
import {
  allowedStatuses,
  canCreateTask,
  checkMove,
  sortTasks,
  STATUS_LABEL,
  STATUSES,
} from "../service"
import { NewTaskDialog } from "./new-task-dialog"
import { RiskLevelPill } from "@/features/copilot/components/risk-pill"
import { TaskCardFace } from "./task-card"
import { AssigneeAvatar, DueChip, PriorityDot, TaskStatusPill } from "./task-meta"

export type Viewer = { id: string; role: MemberRole }
export type Assignable = { id: string; name: string; image: string | null }

type Props = {
  projectId: string
  tasks: TaskCard[]
  members: Assignable[]
  viewer: Viewer
  readOnly: boolean
  today: string
  hasAnyTasks: boolean
}

function useParamsNav() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const set = (patch: Record<string, string | null>, opts: { scroll?: boolean } = {}) => {
    const next = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") next.delete(k)
      else next.set(k, v)
    }
    const qs = next.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: opts.scroll ?? false })
  }
  return { sp, set }
}

/** Keyboard: arrows jump between columns (space lifts/drops). */
const columnKeyboard: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  const { droppableRects, active } = context
  if (!active) return undefined
  const rects = [...droppableRects.values()].sort((a, b) => a.left - b.left)
  if (event.code !== "ArrowRight" && event.code !== "ArrowLeft") return undefined
  event.preventDefault()
  const x = currentCoordinates.x
  const idx = rects.findIndex((r) => x >= r.left - 1 && x < r.left + r.width)
  const nextIdx =
    event.code === "ArrowRight" ? Math.min(rects.length - 1, idx + 1) : Math.max(0, idx - 1)
  const target = rects[nextIdx < 0 ? 0 : nextIdx]
  return { x: target.left + 12, y: target.top + 40 }
}

export function TasksView({
  projectId,
  tasks,
  members,
  viewer,
  readOnly,
  today,
  hasAnyTasks,
}: Props) {
  const { sp, set } = useParamsNav()
  const view = sp.get("view") === "list" ? "list" : "board"
  const sort = (sp.get("sort") as "due" | "priority" | null) ?? null
  const [, startMove] = useTransition()
  const [optimistic, applyMove] = useOptimistic(
    tasks,
    (state, m: { id: string; status: TaskStatus }) =>
      state.map((t) => (t.id === m.id ? { ...t, status: m.status } : t)),
  )
  const canCreate = !readOnly && canCreateTask(viewer.role)
  const [newTask, setNewTask] = useState<{ open: boolean; status: TaskStatus }>(() => ({
    open: canCreate && sp.get("new") === "1",
    status: "todo",
  }))
  const [mobileStatus, setMobileStatus] = useState<TaskStatus>("todo")
  const [moveFor, setMoveFor] = useState<TaskCard | null>(null)

  const openTask = (n: number) => set({ task: String(n) })

  function doMove(t: TaskCard, to: TaskStatus, opts: { undo?: boolean } = {}) {
    const check = checkMove(viewer.role, { ...t, createdById: t.createdById }, viewer.id, to)
    if (!check.ok) {
      toast.error(check.error)
      return
    }
    if (t.status === to) return
    const from = t.status
    startMove(async () => {
      applyMove({ id: t.id, status: to })
      const res = await moveTask({ taskId: t.id, status: to })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      if (!opts.undo) {
        toast(`Moved #${t.number} to ${STATUS_LABEL[to]}`, {
          duration: 5000,
          action: {
            label: "Undo",
            onClick: () => doMove({ ...t, status: to }, from, { undo: true }),
          },
        })
      }
    })
  }

  const byStatus = useMemo(() => {
    const map = Object.fromEntries(STATUSES.map((s) => [s, [] as TaskCard[]])) as Record<
      TaskStatus,
      TaskCard[]
    >
    for (const t of optimistic) map[t.status].push(t)
    for (const s of STATUSES) map[s] = sortTasks(map[s], today)
    return map
  }, [optimistic, today])

  // --- Filters --------------------------------------------------------------------------
  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={sp.get("assignee") ?? "all"}
        onValueChange={(v) => set({ assignee: v === "all" ? null : v })}
      >
        <SelectTrigger className="w-[150px]" aria-label="Assignee">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All people</SelectItem>
          <SelectItem value="me">Me</SelectItem>
          {members
            .filter((m) => m.id !== viewer.id)
            .map((m) => (
              <SelectItem key={m.id} value={m.id}>
                <span className="block max-w-[200px] truncate">{m.name}</span>
              </SelectItem>
            ))}
          <SelectItem value="unassigned">Unassigned</SelectItem>
        </SelectContent>
      </Select>
      <Select
        value={sp.get("priority") ?? "all"}
        onValueChange={(v) => set({ priority: v === "all" ? null : v })}
      >
        <SelectTrigger className="w-[140px]" aria-label="Priority">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All priorities</SelectItem>
          <SelectItem value="high">High</SelectItem>
          <SelectItem value="medium">Medium</SelectItem>
          <SelectItem value="low">Low</SelectItem>
        </SelectContent>
      </Select>
      <form
        className="relative min-w-0 flex-1 sm:max-w-60"
        onSubmit={(e) => {
          e.preventDefault()
          set({ q: String(new FormData(e.currentTarget).get("q") ?? "") })
        }}
      >
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          name="q"
          defaultValue={sp.get("q") ?? ""}
          placeholder="Filter tasks"
          aria-label="Filter tasks"
          className="pl-8"
          onBlur={(e) => {
            if (e.currentTarget.value !== (sp.get("q") ?? "")) set({ q: e.currentTarget.value })
          }}
        />
      </form>
    </div>
  )

  const header = (
    <div className="flex flex-col gap-4">
      <AreaHeader
        projectId={projectId}
        area="work"
        role={viewer.role}
        active="tasks"
        actions={
          <>
            <div
              className="inline-flex rounded-lg bg-muted p-1"
              role="radiogroup"
              aria-label="View"
            >
              {(["board", "list"] as const).map((v) => {
                const Icon = v === "board" ? Columns3 : List
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={view === v}
                    onClick={() => set({ view: v === "board" ? null : "list", sort: null })}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm pointer-coarse:h-10",
                      view === v ? "bg-card font-medium shadow-card" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {v === "board" ? "Board" : "List"}
                  </button>
                )
              })}
            </div>
            {canCreate ? (
              <Button onClick={() => setNewTask({ open: true, status: "todo" })}>
                <Plus className="size-4" aria-hidden /> New task
              </Button>
            ) : null}
          </>
        }
      />
      {hasAnyTasks ? filters : null}
    </div>
  )

  if (!hasAnyTasks) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState title="No tasks yet.">
          {canCreate ? (
            <Button onClick={() => setNewTask({ open: true, status: "todo" })}>
              Create your first task
            </Button>
          ) : null}
        </EmptyState>
        <NewTaskDialog
          projectId={projectId}
          open={newTask.open}
          status={newTask.status}
          onOpenChange={(open) => {
            setNewTask((s) => ({ ...s, open }))
            if (!open && sp.get("new")) set({ new: null })
          }}
          members={members}
          viewer={viewer}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {header}
      {view === "board" ? (
        <>
          <DesktopBoard
            byStatus={byStatus}
            viewer={viewer}
            readOnly={readOnly}
            today={today}
            canCreate={canCreate}
            onOpen={openTask}
            onMove={doMove}
            onAdd={(status) => setNewTask({ open: true, status })}
          />
          <MobileBoard
            byStatus={byStatus}
            status={mobileStatus}
            setStatus={setMobileStatus}
            today={today}
            onOpen={openTask}
            onMoveMenu={(t) => setMoveFor(t)}
            showMove={(t) => !readOnly && allowedStatuses(viewer.role, t, viewer.id).length > 0}
          />
        </>
      ) : (
        <TaskList
          tasks={sortTasks(optimistic, today, sort ?? "board")}
          today={today}
          sort={sort}
          onSort={(s) => set({ sort: s })}
          onOpen={openTask}
        />
      )}

      <NewTaskDialog
        projectId={projectId}
        open={newTask.open}
        status={newTask.status}
        onOpenChange={(open) => {
          setNewTask((s) => ({ ...s, open }))
          if (!open && sp.get("new")) set({ new: null })
        }}
        members={members}
        viewer={viewer}
      />

      <Sheet open={Boolean(moveFor)} onOpenChange={(o) => !o && setMoveFor(null)}>
        <SheetContent side="bottom" className="pb-safe rounded-t-xl">
          <SheetHeader>
            <SheetTitle>Move to…</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col px-2 pb-4">
            {moveFor
              ? allowedStatuses(viewer.role, moveFor, viewer.id).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="flex min-h-11 items-center gap-3 rounded-md px-2 text-left hover:bg-accent disabled:opacity-50"
                    disabled={s === moveFor.status}
                    onClick={() => {
                      const t = moveFor
                      setMoveFor(null)
                      doMove(t, s)
                    }}
                  >
                    <Check
                      className={cn("size-4", s !== moveFor.status && "opacity-0")}
                      aria-hidden
                    />
                    {STATUS_LABEL[s]}
                  </button>
                ))
              : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

// --- Desktop board ------------------------------------------------------------------------

function DesktopBoard({
  byStatus,
  viewer,
  readOnly,
  today,
  canCreate,
  onOpen,
  onMove,
  onAdd,
}: {
  byStatus: Record<TaskStatus, TaskCard[]>
  viewer: Viewer
  readOnly: boolean
  today: string
  canCreate: boolean
  onOpen: (n: number) => void
  onMove: (t: TaskCard, to: TaskStatus) => void
  onAdd: (status: TaskStatus) => void
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: columnKeyboard }),
  )
  const [active, setActive] = useState<TaskCard | null>(null)
  const all = useMemo(() => STATUSES.flatMap((s) => byStatus[s]), [byStatus])
  const allowed = active ? allowedStatuses(viewer.role, active, viewer.id) : []

  function onDragStart(e: DragStartEvent) {
    setActive(all.find((t) => t.id === e.active.id) ?? null)
  }
  function onDragEnd(e: DragEndEvent) {
    const t = all.find((x) => x.id === e.active.id)
    setActive(null)
    const to = e.over?.id as TaskStatus | undefined
    if (!t || !to || to === t.status) return
    onMove(t, to)
  }

  return (
    <DndContext
      id="task-board"
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActive(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable:
            "Press space to lift the task. Use left and right arrows to pick a column, then space to drop.",
        },
      }}
    >
      <div className="hidden gap-4 md:grid md:grid-cols-4">
        {STATUSES.map((s) => (
          <Column
            key={s}
            status={s}
            tasks={byStatus[s]}
            highlight={Boolean(active) && active?.status !== s && allowed.includes(s)}
            today={today}
            onOpen={onOpen}
            draggable={(t) => !readOnly && allowedStatuses(viewer.role, t, viewer.id).length > 0}
            onAdd={canCreate && (s === "todo" || s === "in_progress") ? () => onAdd(s) : undefined}
          />
        ))}
      </div>
      <DragOverlay>
        {active ? (
          <TaskCardFace
            task={active}
            today={today}
            onOpen={() => {}}
            className="rotate-1 shadow-overlay"
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

function Column({
  status,
  tasks,
  highlight,
  today,
  onOpen,
  draggable,
  onAdd,
}: {
  status: TaskStatus
  tasks: TaskCard[]
  highlight: boolean
  today: string
  onOpen: (n: number) => void
  draggable: (t: TaskCard) => boolean
  onAdd?: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABEL[status]}
      className={cn(
        "flex min-h-40 min-w-0 flex-col gap-2 rounded-xl bg-muted/60 p-2 transition-colors duration-150",
        highlight && "bg-primary/8 ring-1 ring-primary/40",
        highlight && isOver && "bg-primary/14 ring-primary",
      )}
    >
      <h2 className="flex items-center gap-2 px-1 pt-1 text-sm font-semibold">
        {STATUS_LABEL[status]}
        <span className="tabular font-normal text-muted-foreground">{tasks.length}</span>
      </h2>
      {tasks.length === 0 ? (
        <p className="px-1 py-3 text-sm text-muted-foreground">No tasks</p>
      ) : null}
      {tasks.map((t) => (
        <DraggableCard
          key={t.id}
          task={t}
          today={today}
          onOpen={() => onOpen(t.number)}
          enabled={draggable(t)}
        />
      ))}
      {onAdd ? (
        <Button variant="ghost" className="justify-start text-muted-foreground" onClick={onAdd}>
          <Plus className="size-4" aria-hidden /> Add task
        </Button>
      ) : null}
    </section>
  )
}

function DraggableCard({
  task,
  today,
  onOpen,
  enabled,
}: {
  task: TaskCard
  today: string
  onOpen: () => void
  enabled: boolean
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: !enabled,
  })
  return (
    <div
      ref={setNodeRef}
      {...(enabled ? listeners : {})}
      {...(enabled ? attributes : {})}
      aria-roledescription={enabled ? "Draggable task" : undefined}
      className={cn(
        enabled && "cursor-grab touch-manipulation active:cursor-grabbing",
        "rounded-xl",
      )}
    >
      <TaskCardFace task={task} today={today} onOpen={onOpen} dragging={isDragging} />
    </div>
  )
}

// --- Phone board --------------------------------------------------------------------------

function MobileBoard({
  byStatus,
  status,
  setStatus,
  today,
  onOpen,
  onMoveMenu,
  showMove,
}: {
  byStatus: Record<TaskStatus, TaskCard[]>
  status: TaskStatus
  setStatus: (s: TaskStatus) => void
  today: string
  onOpen: (n: number) => void
  onMoveMenu: (t: TaskCard) => void
  showMove: (t: TaskCard) => boolean
}) {
  return (
    <div className="flex flex-col gap-3 md:hidden">
      <div
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
        role="tablist"
        aria-label="Status"
      >
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm whitespace-nowrap",
              status === s
                ? "border-primary bg-primary/12 font-medium text-primary"
                : "bg-card text-muted-foreground",
            )}
          >
            {STATUS_LABEL[s]}
            <span className="tabular">{byStatus[s].length}</span>
          </button>
        ))}
      </div>
      {byStatus[status].length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No tasks</p>
      ) : (
        byStatus[status].map((t) => (
          <TaskCardFace
            key={t.id}
            task={t}
            today={today}
            onOpen={() => onOpen(t.number)}
            onMoveMenu={showMove(t) ? () => onMoveMenu(t) : undefined}
          />
        ))
      )}
    </div>
  )
}

function SortHeader({
  by,
  sort,
  onSort,
  children,
}: {
  by: "due" | "priority"
  sort: "due" | "priority" | null
  onSort: (s: "due" | "priority" | null) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={() => onSort(sort === by ? null : by)}
      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
      aria-label={`Sort by ${by}`}
    >
      {children}
      {sort === by ? (
        <ArrowDown className="size-3.5" aria-hidden />
      ) : (
        <ArrowUp className="size-3.5 opacity-30" aria-hidden />
      )}
    </button>
  )
}

// --- List view ----------------------------------------------------------------------------

function TaskList({
  tasks,
  today,
  sort,
  onSort,
  onOpen,
}: {
  tasks: TaskCard[]
  today: string
  sort: "due" | "priority" | null
  onSort: (s: "due" | "priority" | null) => void
  onOpen: (n: number) => void
}) {
  if (tasks.length === 0)
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No tasks match these filters.
      </p>
    )
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card shadow-card md:block">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-16 px-4 py-2 font-medium">#</th>
              <th className="px-4 py-2 font-medium">Title</th>
              <th className="w-36 px-4 py-2 font-medium">Status</th>
              <th className="w-44 px-4 py-2 font-medium">Assignee</th>
              <th className="w-40 px-4 py-2">
                <SortHeader by="due" sort={sort} onSort={onSort}>
                  Due
                </SortHeader>
              </th>
              <th className="w-32 px-4 py-2">
                <SortHeader by="priority" sort={sort} onSort={onSort}>
                  Priority
                </SortHeader>
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => (
              <tr
                key={t.id}
                className="cursor-pointer border-b last:border-0 hover:bg-accent/50"
                onClick={() => onOpen(t.number)}
              >
                <td className="tabular px-4 py-2 text-muted-foreground">#{t.number}</td>
                <td className="px-4 py-2">
                  <button
                    type="button"
                    className="block w-full truncate text-left font-medium"
                    title={t.title}
                    onClick={() => onOpen(t.number)}
                  >
                    {t.title}
                  </button>
                  {t.risk ? <RiskLevelPill level={t.risk} className="mt-1 h-5 px-1.5" /> : null}
                </td>
                <td className="px-4 py-2">
                  <TaskStatusPill status={t.status} />
                </td>
                <td className="px-4 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <AssigneeAvatar name={t.assigneeName} image={t.assigneeImage} />
                    <span
                      className={cn("truncate", !t.assigneeName && "text-muted-foreground")}
                      title={t.assigneeName ?? undefined}
                    >
                      {t.assigneeName ?? "Unassigned"}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-2">
                  {t.dueDate ? (
                    <DueChip dueDate={t.dueDate} status={t.status} today={today} />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="px-4 py-2">
                  <PriorityDot priority={t.priority} withLabel />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-card md:hidden">
        {tasks.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="flex w-full flex-col gap-1 p-3 text-left"
              onClick={() => onOpen(t.number)}
            >
              <span className="line-clamp-2 font-medium break-words">{t.title}</span>
              {t.risk ? <RiskLevelPill level={t.risk} className="h-5 px-1.5" /> : null}
              <span className="truncate text-xs text-muted-foreground">
                {STATUS_LABEL[t.status]} · {t.assigneeName?.split(" ")[0] ?? "Unassigned"}
                {t.dueDate ? ` · ${dueText(t, today)}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function dueText(t: TaskCard, today: string) {
  if (!t.dueDate) return ""
  if (t.status !== "done" && t.dueDate < today) return "Overdue"
  if (t.dueDate === today) return "Due today"
  return `Due ${new Date(`${t.dueDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`
}

import type { Metadata } from "next"
import { CalendarView } from "@/features/calendar/components/calendar-view"
import { calendarDeliverables, calendarTasks } from "@/features/calendar/queries"
import {
  loadRange,
  meetingItems,
  parseCalendarParams,
  proposalItems,
} from "@/features/calendar/service"
import { calendarProposalOptions } from "@/features/meetings/proposal-queries"
import { calendarMeetings } from "@/features/meetings/queries"
import { TimelineView } from "@/features/timeline/components/timeline-view"
import { listMilestones, listPhases } from "@/features/timeline/queries"
import { addDays, manilaMidnight, manilaToday } from "@/lib/format"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Calendar" }

export default async function CalendarPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/calendar">) {
  const { id } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "task.view")
  const now = new Date()
  const today = manilaToday(now)
  const { view, date, filters } = parseCalendarParams(sp, today)
  const viewer = { id: ctx.user.id, role: ctx.role }
  const readOnly = Boolean(ctx.project.archivedAt)
  const range = loadRange(date)
  const [tasks, deliverables, meetings, proposed] = await Promise.all([
    view === "timeline" ? Promise.resolve([]) : calendarTasks(id, range.from, range.to),
    calendarDeliverables(id, viewer),
    view === "timeline"
      ? Promise.resolve([])
      : calendarMeetings(id, manilaMidnight(range.from), manilaMidnight(addDays(range.to, 1))),
    view === "timeline"
      ? Promise.resolve([])
      : calendarProposalOptions(
          id,
          manilaMidnight(range.from),
          manilaMidnight(addDays(range.to, 1)),
          now,
        ),
  ])
  const isTimeline = view === "timeline"
  const [phases, milestones] = isTimeline
    ? await Promise.all([listPhases(id), listMilestones(id, deliverables)])
    : [[], []]
  const canEditTimeline = can(ctx.role, "timeline.edit") && !readOnly
  const items = [
    ...tasks,
    ...meetingItems(meetings),
    ...proposalItems(proposed),
    ...(view === "timeline"
      ? []
      : deliverables.filter((d) => d.day >= range.from && d.day <= range.to)),
  ]

  return (
    <CalendarView
      projectId={id}
      items={items}
      viewer={viewer}
      readOnly={readOnly}
      today={today}
      nowMs={now.getTime()}
      view={view}
      date={date}
      filters={filters}
      timeline={
        isTimeline ? (
          <TimelineView
            projectId={id}
            phases={phases}
            milestones={milestones}
            deadlines={deliverables}
            deliverableOptions={
              canEditTimeline ? deliverables.map((d) => ({ id: d.id, title: d.title })) : []
            }
            today={today}
            nowMs={now.getTime()}
            canEdit={canEditTimeline}
            openNew={sp.new === "phase"}
          />
        ) : null
      }
    />
  )
}

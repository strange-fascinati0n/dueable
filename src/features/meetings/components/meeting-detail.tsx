import { ExternalLink, Info, Video } from "lucide-react"
import Link from "next/link"
import { DownloadPdfButton } from "@/components/download-pdf"
import { PrintHeader } from "@/components/print-header"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/user-avatar"
import { cn } from "@/lib/utils"
import type { MemberRole } from "@/server/db/schema"
import {
  type AttendancePerson,
  type AttendanceStatus,
  attendanceCount,
  CANCELLED_BANNER,
  type CheckInLine,
  type Correction,
  type MeetingPhase,
  meetingWhen,
  NO_MINUTES,
  shownStatus,
} from "../service"
import { leaderNoteText } from "../proposals"
import { GenerateMinutesButton } from "@/features/copilot/components/minutes-sheet"
import { DecisionList } from "./decisions-section"
import { CheckInButton } from "./check-in-button"
import { AttendancePill, PhasePill, PlaceLine } from "./meeting-bits"
import {
  ActionItemList,
  type ActionItemView,
  AttendanceSelect,
  MinutesEditor,
} from "./meeting-editors"
import { MeetingMenu, RestoreButton } from "./meeting-menu"
import { MeetingSection } from "./section"

export type DetailMeeting = {
  id: string
  title: string
  startsAt: Date
  endsAt: Date
  cancelledAt: Date | null
  location: string | null
  meetingUrl: string | null
  agenda: string
  minutes: string
}

export type DetailRow = { userId: string; status: AttendanceStatus; checkedInAt: Date | null }

/** "meet.google.com/abc-defg-hij" (shown as text; "Join meeting" is the control). */
function linkText(url: string): string {
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname === "/" ? "" : u.pathname}`
  } catch {
    return url
  }
}

export function MeetingDetail({
  projectId,
  printLine,
  printTitle,
  m,
  phase,
  now,
  canManage,
  canCorrect,
  checkIn,
  people,
  rows,
  names,
  items,
  assignable,
  googleSlot,
  googleNote,
  canExtract = false,
  decisions,
  canDecide = false,
  notice,
  leaderNotes,
  proposalHref,
}: {
  projectId: string
  /** Paper only: "Thesis Group 3 · Meeting · As of Dec 6, 2026, 3:42 PM". */
  printLine: string
  printTitle: string
  m: DetailMeeting
  phase: MeetingPhase
  now: Date
  canManage: boolean
  canCorrect: boolean
  checkIn: CheckInLine
  people: { main: AttendancePerson[]; advisers: AttendancePerson[] }
  rows: DetailRow[]
  names: Map<string, { name: string; image: string | null }>
  items: ActionItemView[]
  assignable: { userId: string; name: string }[]
  /** Google owner's extras (Open in Google Calendar / Create Meet link). */
  googleSlot?: React.ReactNode
  /** Note for other Leaders on a Google meeting. */
  googleNote?: string | null
  /** Leader on an active project: "Generate minutes with AI" (co-pilot; ended meetings only). */
  canExtract?: boolean
  decisions: { id: string; text: string }[]
  /** Leader on an active project: add, edit and remove decisions. */
  canDecide?: boolean
  /** "I can't attend" button or card (Leaders/Members). */
  notice?: React.ReactNode
  /** Leaders only: active "I can't attend" reasons by person. */
  leaderNotes?: Map<string, string>
  /** Leaders only: the proposal this meeting was picked from. */
  proposalHref?: string | null
}) {
  const cancelled = phase === "cancelled"
  const started = now >= m.startsAt
  const rowOf = new Map(rows.map((r) => [r.userId, r]))
  const count = attendanceCount(people.main, rows)
  const nameOf = (id: string) => names.get(id) ?? { name: "Deleted user", image: null }

  const person = (p: { userId: string; role: MemberRole }) => {
    const row = rowOf.get(p.userId) ?? null
    const status = shownStatus(row, m, now)
    const { name, image } = nameOf(p.userId)
    const value: Correction = row?.status ?? "absent"
    const note = leaderNotes?.get(p.userId)
    return (
      <li key={p.userId} className="flex min-h-12 items-center gap-3 py-1.5">
        <UserAvatar name={name} image={image} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm" title={name}>
            {name}
          </span>
          {note ? (
            <span className="text-xs break-words text-muted-foreground">
              {leaderNoteText(note)}
            </span>
          ) : null}
        </span>
        {canCorrect ? (
          <>
            <span data-print="hide" className="contents">
              <AttendanceSelect
                projectId={projectId}
                meetingId={m.id}
                userId={p.userId}
                name={name}
                value={value}
                ended={now >= m.endsAt}
              />
            </span>
            <span className="hidden print:inline-flex">
              <AttendancePill status={status} />
            </span>
          </>
        ) : (
          <AttendancePill status={status} />
        )}
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-6" data-meeting>
      <PrintHeader title={printTitle} line={printLine} />
      <header className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1
            className={cn(
              "text-display break-words",
              // Not text-muted-foreground: cn() would drop text-display as a conflicting text-* class.
              cancelled && "line-through opacity-60",
            )}
          >
            {m.title}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>{meetingWhen(m, now)}</span>
            <PhasePill phase={phase} />
          </p>
          <PlaceLine
            location={m.location}
            online={false}
            className="text-sm text-muted-foreground"
          />
          {m.meetingUrl && !cancelled ? (
            <p className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
              <Video className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{linkText(m.meetingUrl)}</span>
            </p>
          ) : null}
        </div>
        {canManage ? (
          <MeetingMenu projectId={projectId} meetingId={m.id} cancelled={cancelled} />
        ) : (
          <DownloadPdfButton compact className="shrink-0" />
        )}
      </header>

      {cancelled ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm"
        >
          <Info className="size-4 shrink-0 text-danger" aria-hidden />
          <span className="flex-1">{CANCELLED_BANNER}</span>
          {canManage ? <RestoreButton projectId={projectId} meetingId={m.id} /> : null}
        </div>
      ) : null}

      {googleNote ? <p className="text-sm text-muted-foreground">{googleNote}</p> : null}
      {proposalHref ? (
        <p className="text-sm text-muted-foreground">
          Picked from a proposal ·{" "}
          <Link
            href={proposalHref}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            See answers
          </Link>
        </p>
      ) : null}

      {!cancelled && (checkIn.kind !== "none" || m.meetingUrl || googleSlot || notice) ? (
        <div
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"
          data-print="hide"
        >
          <CheckInSpot projectId={projectId} meetingId={m.id} line={checkIn} />
          {notice}
          {m.meetingUrl ? (
            <Button asChild variant="outline" className="min-h-11 w-full sm:w-auto">
              <a href={m.meetingUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden /> Join meeting
              </a>
            </Button>
          ) : null}
          {googleSlot}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
        <MeetingSection title="Agenda" className="md:col-start-1">
          {m.agenda ? (
            <p className="text-sm break-words whitespace-pre-wrap">{m.agenda}</p>
          ) : (
            <p className="text-sm text-muted-foreground">No agenda yet.</p>
          )}
        </MeetingSection>

        <MeetingSection
          title={
            started && !cancelled ? (
              <>
                Attendance{" "}
                <span className="tabular text-muted-foreground">
                  {count.attended} of {count.total}
                </span>
              </>
            ) : (
              "Attendance"
            )
          }
          defaultOpen={false}
          className="md:col-start-2 md:row-span-4 md:row-start-1"
        >
          {people.main.length ? (
            <ul className="flex flex-col">{people.main.map(person)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">No members yet.</p>
          )}
          {people.advisers.length ? (
            <div className="mt-3 border-t pt-3">
              <h3 className="text-xs font-semibold text-muted-foreground">Advisers</h3>
              <ul className="flex flex-col">{people.advisers.map(person)}</ul>
            </div>
          ) : null}
        </MeetingSection>

        <MeetingSection
          title="Minutes"
          defaultOpen={phase === "past" || Boolean(m.minutes)}
          className="md:col-start-1"
        >
          {canExtract && phase === "past" ? (
            <div className="mb-3 flex flex-col gap-1 border-b pb-3" data-print="hide">
              <GenerateMinutesButton
                projectId={projectId}
                meetingId={m.id}
                minutes={m.minutes}
                people={assignable}
              />
              <p className="text-xs text-muted-foreground">
                Paste rough notes; you check the minutes, decisions and tasks before anything is
                saved.
              </p>
            </div>
          ) : null}
          {canManage && !cancelled ? (
            // Remount when the saved minutes change (e.g. "Generate minutes" saved new ones), so
            // the box shows them and a later "Save minutes" can't overwrite them with old text.
            <>
              <div data-print="hide">
                <MinutesEditor
                  key={m.minutes}
                  projectId={projectId}
                  meetingId={m.id}
                  initial={m.minutes}
                />
              </div>
              <p className="hidden text-sm break-words whitespace-pre-wrap print:block">
                {m.minutes || NO_MINUTES}
              </p>
            </>
          ) : m.minutes ? (
            <p className="text-sm break-words whitespace-pre-wrap">{m.minutes}</p>
          ) : (
            <p className="text-sm text-muted-foreground">{NO_MINUTES}</p>
          )}
        </MeetingSection>

        <MeetingSection
          title="Decisions"
          defaultOpen={decisions.length > 0}
          className="md:col-start-1"
        >
          <DecisionList
            projectId={projectId}
            meetingId={m.id}
            decisions={decisions}
            editable={canDecide && !cancelled}
          />
        </MeetingSection>

        <MeetingSection
          title="Action items"
          defaultOpen={items.length > 0}
          className="md:col-start-1"
        >
          <ActionItemList
            projectId={projectId}
            meetingId={m.id}
            items={items}
            editable={canManage && !cancelled}
            people={assignable}
            nowMs={now.getTime()}
          />
        </MeetingSection>
      </div>
    </div>
  )
}

function CheckInSpot({
  projectId,
  meetingId,
  line,
}: {
  projectId: string
  meetingId: string
  line: CheckInLine
}) {
  switch (line.kind) {
    case "button":
      return (
        <CheckInButton
          projectId={projectId}
          meetingId={meetingId}
          size="lg"
          className="w-full sm:w-auto"
        />
      )
    case "opens":
    case "checkedIn":
      return <p className="text-sm text-muted-foreground">{line.text}</p>
    case "status":
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          You: <AttendancePill status={line.status} />
        </p>
      )
    default:
      return null
  }
}

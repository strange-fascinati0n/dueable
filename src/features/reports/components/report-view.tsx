// The report itself. Presentational only (no hooks, no server imports): used by the report pages
// and by the form's live preview. Screen: cards on phones, tables from md; print: always tables.
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  CircleCheck,
  Clock,
  Contrast,
  Flag,
  PieChart,
  Users,
} from "lucide-react"
import { AiBadge } from "@/components/ai-badge"
import { StatusPill, type Tone } from "@/components/status-pill"
import { LatePill, PersonStatusPill } from "@/features/submissions/components/pills"
import type { PhaseStatus } from "@/features/timeline/service"
import { PHASE_STATUS_LABEL, rangeLabel } from "@/features/timeline/service"
import { formatDateTime, formatShortDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import {
  countsText,
  endedBeforeToday,
  figuresAsOf,
  meetingsHeldText,
  type MemberRow,
  NO_ACTIVITY,
  NO_DELIVERABLES,
  NO_NOTES,
  NO_PEER,
  NOTE_FIELDS,
  printedLine,
  rangeText,
  type ReportData,
  type ReportDeliverable,
  summaryNote,
  TEMPLATE_LABEL,
} from "../service"

const PHASE_UI: Record<PhaseStatus, { icon: typeof Circle; tone: Tone }> = {
  upcoming: { icon: Circle, tone: "neutral" },
  active: { icon: Contrast, tone: "accent" },
  done: { icon: CircleCheck, tone: "success" },
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="report-h2 text-title">{children}</h2>
}

function Tile({
  icon: Icon,
  value,
  label,
  danger,
}: {
  icon: typeof Circle
  value: string
  label: string
  danger?: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-xl border bg-card p-4 shadow-card",
        danger && "border-danger/30 bg-danger/12 text-danger",
      )}
      data-print="card"
    >
      <Icon className={cn("mt-0.5 size-5 shrink-0", !danger && "text-primary")} aria-hidden />
      <div className="flex min-w-0 flex-col">
        <span className="tabular text-lead font-semibold">{value}</span>
        <span className={cn("text-xs", danger ? "text-danger" : "text-muted-foreground")}>
          {label}
        </span>
      </div>
    </div>
  )
}

function Summary({ data }: { data: ReportData }) {
  const s = data.summary
  const now = data.asOf
  return (
    <section className="flex flex-col gap-4" aria-labelledby="r-summary">
      <SectionHeading>
        <span id="r-summary">Progress summary</span>
      </SectionHeading>
      {data.noActivity ? <p className="text-sm text-muted-foreground">{NO_ACTIVITY}</p> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
        <Tile
          icon={CheckCircle2}
          value={`${s.doneInRange} done`}
          label="Tasks completed in this period"
        />
        <Tile
          icon={Clock}
          value={s.dueInRange ? `${s.dueOnTime}/${s.dueInRange} on time` : "— on time"}
          label="Tasks due in this period, finished on time"
        />
        <Tile
          icon={PieChart}
          value={s.completion === null ? "—" : `${s.completion}% complete`}
          label={
            s.completion === null
              ? "No tasks yet"
              : `Overall now: ${s.doneNow} of ${s.totalNow} tasks done`
          }
        />
        <Tile
          icon={AlertTriangle}
          value={`${s.overdueAtEnd} overdue`}
          label={
            endedBeforeToday(data.range, now)
              ? `Open and overdue on ${formatShortDate(data.range.to, now)}`
              : "Open and overdue today"
          }
          danger={s.overdueAtEnd > 0}
        />
      </div>
      {s.meetingsHeld ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4 shrink-0" aria-hidden />
          {meetingsHeldText(s.meetingsHeld)}
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
        <div className="flex flex-col gap-2" data-print="avoid-break">
          <h3 className="text-sm font-semibold">Phases in this period</h3>
          {s.phases.length ? (
            <ul className="flex flex-col gap-2">
              {s.phases.map((p) => {
                const ui = PHASE_UI[p.status]
                return (
                  <li
                    key={`${p.name}-${p.startDate}`}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                  >
                    <span className="min-w-0 font-medium break-words">{p.name}</span>
                    <span className="text-muted-foreground">
                      {rangeLabel(p.startDate, p.endDate, now)}
                    </span>
                    <StatusPill tone={ui.tone} icon={ui.icon}>
                      {PHASE_STATUS_LABEL[p.status]}
                    </StatusPill>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No phases in this period.</p>
          )}
        </div>
        <div className="flex flex-col gap-2" data-print="avoid-break">
          <h3 className="text-sm font-semibold">Milestones</h3>
          {s.milestones.length || s.nextMilestones.length ? (
            <ul className="flex flex-col gap-2">
              {s.milestones.map((m) => (
                <MilestoneItem key={`in-${m.name}-${m.date}`} m={m} now={now} />
              ))}
              {s.nextMilestones.length ? (
                <li className="pt-1 text-xs font-medium text-muted-foreground">Next milestones</li>
              ) : null}
              {s.nextMilestones.map((m) => (
                <MilestoneItem key={`next-${m.name}-${m.date}`} m={m} now={now} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No milestones yet.</p>
          )}
        </div>
      </div>
    </section>
  )
}

function MilestoneItem({ m, now }: { m: { name: string; date: string; hit: boolean }; now: Date }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Flag className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 font-medium break-words">{m.name}</span>
      <span className="text-muted-foreground">{formatShortDate(m.date, now)}</span>
      {m.hit ? (
        <StatusPill tone="success" icon={CircleCheck}>
          Reached
        </StatusPill>
      ) : (
        <StatusPill tone="neutral" icon={Circle}>
          Upcoming
        </StatusPill>
      )}
    </li>
  )
}

function DeliverableBlock({ d, now }: { d: ReportDeliverable; now: Date }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card" data-print="row">
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold break-words">{d.title}</h3>
        <p className="text-xs text-muted-foreground">Due {formatDateTime(d.dueAt)}</p>
        <p className="tabular text-sm">{countsText(d.counts)}</p>
      </div>
      {d.rows.length ? (
        <>
          <div className="hidden overflow-x-auto md:block print:block" data-print="table">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Name
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Submitted
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Latest review
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {d.rows.map((r) => (
                  <tr key={r.userId}>
                    <td className="py-2 pr-3 break-words">
                      {r.name}
                      {r.former ? (
                        <span className="text-xs text-muted-foreground"> · Former member</span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3">
                      <span className="flex flex-wrap gap-1">
                        <PersonStatusPill status={r.status} />
                        {r.late ? <LatePill /> : null}
                      </span>
                    </td>
                    <td className="tabular py-2 pr-3">
                      {r.submittedAt ? formatShortDate(r.submittedAt, now) : "—"}
                    </td>
                    <td className="py-2">{r.reviewText ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col divide-y md:hidden print:hidden">
            {d.rows.map((r) => (
              <li key={r.userId} className="flex flex-col gap-1 py-2">
                <span className="text-sm font-medium break-words">
                  {r.name}
                  {r.former ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      · Former member
                    </span>
                  ) : null}
                </span>
                <span className="flex flex-wrap gap-1">
                  <PersonStatusPill status={r.status} />
                  {r.late ? <LatePill /> : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  Submitted {r.submittedAt ? formatShortDate(r.submittedAt, now) : "—"} · Latest
                  review {r.reviewText ?? "—"}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}

function Deliverables({ data }: { data: ReportData }) {
  return (
    <section className="flex flex-col gap-4" aria-labelledby="r-deliverables">
      <SectionHeading>
        <span id="r-deliverables">Deliverables</span>
      </SectionHeading>
      {data.deliverables.length ? (
        <div className="flex flex-col gap-3">
          {data.deliverables.map((d) => (
            <DeliverableBlock key={d.id} d={d} now={data.asOf} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{NO_DELIVERABLES}</p>
      )}
    </section>
  )
}

function Peer({ value }: { value: string | null }) {
  return value ? (
    <span className="tabular">{value}</span>
  ) : (
    <span title={NO_PEER} className="text-muted-foreground">
      —<span className="sr-only"> ({NO_PEER})</span>
    </span>
  )
}

function OverdueCount({ n }: { n: number }) {
  if (n === 0) return <span className="tabular">0</span>
  return (
    <span className="tabular inline-flex items-center gap-1 rounded-full bg-danger/12 px-2 font-medium text-danger">
      <AlertTriangle className="size-3.5" aria-hidden />
      {n}
    </span>
  )
}

const MEMBER_COLS = [
  "Done",
  "On time",
  "Open",
  "Overdue",
  "Submissions on time",
  "Meetings attended",
  "Peer evaluation average",
]

function Members({ data }: { data: ReportData }) {
  const rows = data.members
  const now = data.asOf
  const asOf = endedBeforeToday(data.range, now)
    ? `Open and Overdue as of ${formatShortDate(data.range.to, now)}.`
    : "Open and Overdue as of today."
  const cells = (r: MemberRow) => [
    String(r.done),
    r.onTime,
    String(r.open),
    <OverdueCount key="o" n={r.overdue} />,
    r.subs,
    r.meetings,
    <Peer key="p" value={r.peer} />,
  ]
  return (
    <section className="flex flex-col gap-4" aria-labelledby="r-members">
      <SectionHeading>
        <span id="r-members">Per-member contribution</span>
      </SectionHeading>
      {rows.length ? (
        <>
          <div
            className="hidden overflow-x-auto rounded-xl border bg-card shadow-card md:block print:block"
            data-print="table"
          >
            <table className="w-full border-collapse text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    Name
                  </th>
                  {MEMBER_COLS.map((c) => (
                    <th key={c} scope="col" className="px-3 py-2 text-right font-medium">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.userId}>
                    <th scope="row" className="px-3 py-2 text-left font-medium break-words">
                      {r.name}
                      {r.former ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          Former member
                        </span>
                      ) : null}
                    </th>
                    {cells(r).map((c, i) => (
                      <td key={i} className="tabular px-3 py-2 text-right">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 md:hidden print:hidden">
            {rows.map((r) => (
              <div
                key={r.userId}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card"
              >
                <span className="font-medium break-words">
                  {r.name}
                  {r.former ? (
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      · Former member
                    </span>
                  ) : null}
                </span>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
                  {cells(r).map((c, i) => (
                    <div key={MEMBER_COLS[i]} className="flex flex-col">
                      <dt className="text-xs text-muted-foreground">{MEMBER_COLS[i]}</dt>
                      <dd className="tabular font-medium">{c}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{asOf}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No members yet.</p>
      )}
    </section>
  )
}

function NarrativeSummary({
  data,
  reviewActions,
}: {
  data: ReportData
  reviewActions?: React.ReactNode
}) {
  if (!data.summaryText) return null
  const state = data.summaryState ?? "reviewed"
  const unreviewed = state === "ai_unreviewed" || state === "basic_unreviewed"
  const note = summaryNote(state)
  return (
    <section className="flex flex-col gap-2" aria-labelledby="r-narrative" data-print="avoid-break">
      <SectionHeading>
        <span id="r-narrative" className="inline-flex items-center gap-2">
          Summary
          {data.summaryAiAssisted ? (
            <AiBadge />
          ) : state === "basic_unreviewed" ? (
            <AiBadge basic />
          ) : null}
        </span>
      </SectionHeading>
      {unreviewed ? (
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-warning/40 bg-warning/8 p-3 text-sm"
          data-print="hide"
        >
          <span className="flex min-w-0 flex-[1_1_14rem] items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
            {state === "ai_unreviewed"
              ? "Summary drafted with AI · not reviewed yet"
              : "Basic summary · not reviewed yet"}
          </span>
          {reviewActions}
        </div>
      ) : null}
      <p className="text-sm break-words whitespace-pre-wrap">{data.summaryText}</p>
      {unreviewed && note ? (
        <p className="hidden text-xs text-muted-foreground print:block">{note}</p>
      ) : data.summaryAiBy ? (
        <p className="text-xs text-muted-foreground">
          Summary drafted with AI and reviewed by {data.summaryAiBy}
        </p>
      ) : null}
    </section>
  )
}

function Notes({ data, showEmpty }: { data: ReportData; showEmpty: boolean }) {
  const shown = NOTE_FIELDS.filter((f) => data.notes[f.key] || showEmpty)
  if (!shown.length) return null
  const anyFilled = NOTE_FIELDS.some((f) => data.notes[f.key])
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="r-notes"
      data-print={anyFilled ? undefined : "hide"}
    >
      <SectionHeading>
        <span id="r-notes">Leader&apos;s notes</span>
      </SectionHeading>
      {shown.map((f) => {
        const v = data.notes[f.key]
        return (
          <div key={f.key} className="flex flex-col gap-1" data-print={v ? "avoid-break" : "hide"}>
            <h3 className="report-h3 text-sm font-semibold">{f.label}</h3>
            {v ? (
              <p className="text-sm break-words whitespace-pre-wrap">{v}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{NO_NOTES}</p>
            )}
          </div>
        )
      })}
    </section>
  )
}

/** The full report. `showEmptyNotes`: Leaders see "No notes" on screen for empty sections. */
export function ReportView({
  data,
  showEmptyNotes,
  title,
  actions,
  reviewActions,
  preview = false,
}: {
  data: ReportData
  showEmptyNotes: boolean
  /** Leaders on an unreviewed summary: Mark as reviewed + Edit (hidden in print). */
  reviewActions?: React.ReactNode
  /** Toolbar beside the title (hidden in print). */
  actions?: React.ReactNode
  /** Inside the form's live preview (no h1). */
  preview?: boolean
  /** Shown as the report title (the form's live title in the preview). */
  title?: string
}) {
  const heading = title ?? data.title
  // The form page already has its own h1; the preview's title is plain text there.
  const Heading = preview ? "p" : "h1"
  return (
    <article data-report className="min-w-0">
      {/* A table so the browser repeats the header and footer on every printed page. */}
      <table className="report-frame block w-full print:table">
        <thead className="hidden print:table-header-group">
          <tr>
            <td className="pb-3 text-xs text-muted-foreground">
              {data.projectName} · {heading}
            </td>
          </tr>
        </thead>
        <tfoot className="hidden print:table-footer-group">
          <tr>
            <td className="pt-3 text-xs text-muted-foreground">{printedLine(data.asOf)}</td>
          </tr>
        </tfoot>
        <tbody className="block print:table-row-group">
          <tr className="block print:table-row">
            <td className="flex flex-col gap-8 print:table-cell print:[&>*+*]:mt-8">
              <header className="flex flex-col gap-1">
                <div className="flex flex-wrap items-start gap-3">
                  <Heading className="min-w-0 flex-1 basis-64 text-display break-words">
                    {heading}
                  </Heading>
                  {actions ? (
                    <div className="flex flex-wrap items-center gap-2" data-print="hide">
                      {actions}
                    </div>
                  ) : null}
                </div>
                <p className="text-sm">
                  <span className="font-medium">{data.projectName}</span> · {rangeText(data.range)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {TEMPLATE_LABEL[data.template]} · Prepared by {data.preparedBy}
                </p>
                <p className="text-xs text-muted-foreground">{figuresAsOf(data.asOf)}</p>
              </header>
              <NarrativeSummary data={data} reviewActions={reviewActions} />
              <Summary data={data} />
              <Deliverables data={data} />
              {data.template === "adviser" ? <Members data={data} /> : null}
              <Notes data={data} showEmpty={showEmptyNotes} />
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  )
}

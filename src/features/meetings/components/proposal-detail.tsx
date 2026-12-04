import { CalendarCheck, ChevronDown, CircleCheck, CircleOff, Star, Video } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { StatusPill } from "@/components/status-pill"
import {
  type AnswerRow,
  mostFreeOptionId,
  officialBannerText,
  optionPassed,
  optionTally,
  type OptionTally,
  type ProposalAnswer,
  type ProposalPerson,
  type ProposalState,
  proposedByText,
  summaryText,
  TIME_PASSED,
  WITHDRAWN_BANNER,
} from "../proposals"
import { meetingWhen } from "../service"
import { AnswerButtons } from "./answer-buttons"
import { PlaceLine } from "./meeting-bits"
import { ProposalStatePill } from "./proposal-bits"
import { ProposalMenu } from "./proposal-menu"

export type DetailProposal = {
  id: string
  title: string
  location: string | null
  meetingUrl: string | null
  agenda: string
  creatorName: string
  createdAt: Date
  meetingId: string | null
}

type Option = { id: string; startsAt: Date; endsAt: Date }

const LONG_AGENDA = 280

export function ProposalDetail({
  projectId,
  p,
  state,
  options,
  answers,
  people,
  viewerId,
  canManage,
  canRespond,
  official,
  now,
}: {
  projectId: string
  p: DetailProposal
  state: ProposalState
  options: Option[]
  answers: AnswerRow[]
  people: ProposalPerson[]
  viewerId: string
  /** Leader on a writable project. */
  canManage: boolean
  /** Has meeting.respond on a writable project. */
  canRespond: boolean
  /** The official meeting's start (for the banner), when made official. */
  official: { meetingId: string; startsAt: Date } | null
  now: Date
}) {
  const open = state === "open"
  const tallies = new Map(options.map((o) => [o.id, optionTally(o.id, people, answers)]))
  const future = options.filter((o) => !optionPassed(o, now))
  const best = open ? mostFreeOptionId(future, tallies) : null
  const mine = new Map(
    answers.filter((a) => a.userId === viewerId).map((a) => [a.optionId, a.answer]),
  )
  const showMenu = canManage && (state === "open" || state === "expired")

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h1 className="text-display break-words">{p.title}</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span>{proposedByText(p.creatorName, p.createdAt)}</span>
            <ProposalStatePill state={state} />
          </p>
          <PlaceLine
            location={p.location}
            online={false}
            className="text-sm text-muted-foreground"
          />
          {p.meetingUrl ? (
            <p className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
              <Video className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{p.meetingUrl.replace(/^https:\/\//, "")}</span>
            </p>
          ) : null}
        </div>
        {showMenu ? <ProposalMenu projectId={projectId} proposalId={p.id} /> : null}
      </header>

      {official ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-success/30 bg-success/8 px-4 py-3 text-sm"
        >
          <CalendarCheck className="size-4 shrink-0 text-success" aria-hidden />
          <span className="min-w-0 flex-1">{officialBannerText(official.startsAt, now)}</span>
          <Button asChild variant="outline" size="sm" className="min-h-11 md:min-h-8">
            <Link href={`/p/${projectId}/meetings/${official.meetingId}`}>Open meeting</Link>
          </Button>
        </div>
      ) : null}
      {state === "withdrawn" ? (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border bg-muted px-4 py-3 text-sm"
        >
          <CircleOff className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>{WITHDRAWN_BANNER}</span>
        </div>
      ) : null}

      {p.agenda ? (
        <details
          open={p.agenda.length <= LONG_AGENDA}
          className="group rounded-xl border bg-card px-4 shadow-card"
        >
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-title">
            <span className="flex-1">Agenda</span>
            <ChevronDown
              className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <p className="pb-4 text-sm break-words whitespace-pre-wrap">{p.agenda}</p>
        </details>
      ) : null}

      <section className="flex flex-col gap-3" aria-labelledby="times-h">
        <h2 id="times-h" className="text-title">
          {open ? "Which times work for you?" : "Times"}
        </h2>
        <ul className="flex flex-col gap-3">
          {options.map((o) => {
            const passed = optionPassed(o, now)
            const t = tallies.get(o.id)!
            const when = meetingWhen(o, now)
            return (
              <li
                key={o.id}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{when}</span>
                  {best === o.id ? (
                    <StatusPill tone="success" icon={Star}>
                      Most free
                    </StatusPill>
                  ) : null}
                </div>
                {open && !passed && canRespond ? (
                  <AnswerButtons
                    projectId={projectId}
                    proposalId={p.id}
                    optionId={o.id}
                    value={mine.get(o.id) ?? null}
                    label={when}
                  />
                ) : null}
                {open && passed && canRespond ? (
                  <div className="flex flex-col gap-1">
                    <AnswerButtons
                      projectId={projectId}
                      proposalId={p.id}
                      optionId={o.id}
                      value={mine.get(o.id) ?? null}
                      label={when}
                      disabled
                    />
                    <p className="text-sm text-muted-foreground">{TIME_PASSED}</p>
                  </div>
                ) : null}
                {!open && passed && state === "expired" ? (
                  <p className="text-sm text-muted-foreground">{TIME_PASSED}</p>
                ) : null}
                <p className="tabular text-sm text-muted-foreground">{summaryText(t)}</p>
                <Names tally={t} />
                {open && canManage && !passed ? (
                  <Button asChild className="self-start">
                    <Link href={`/p/${projectId}/meetings/new?proposal=${p.id}&option=${o.id}`}>
                      <CircleCheck aria-hidden /> Make official
                    </Link>
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

const ANSWER_LABEL: Record<ProposalAnswer, string> = { free: "Free", busy: "Busy" }

function Names({ tally }: { tally: OptionTally }) {
  const group = (label: string, names: string[]) =>
    names.length ? (
      <div className="flex flex-col gap-0.5">
        <h4 className="text-xs font-semibold text-muted-foreground">{label}</h4>
        <p className="text-sm break-words">{names.join(", ")}</p>
      </div>
    ) : null
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-primary">
        <span className="group-open:hidden">Show names</span>
        <span className="hidden group-open:inline">Hide names</span>
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="flex flex-col gap-2 pt-1">
        {group(
          "Free",
          tally.free.map((p) => p.name),
        )}
        {group(
          "Busy",
          tally.busy.map((p) => p.name),
        )}
        {group(
          "No answer",
          tally.none.map((p) => p.name),
        )}
        {tally.advisers.length ? (
          <div className="flex flex-col gap-0.5 border-t pt-2">
            <h4 className="text-xs font-semibold text-muted-foreground">Advisers</h4>
            <ul className="text-sm">
              {tally.advisers.map(({ person, answer }) => (
                <li key={person.userId} className="break-words">
                  {person.name}{" "}
                  <span className="text-muted-foreground">
                    · {answer ? ANSWER_LABEL[answer] : "No answer"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  )
}

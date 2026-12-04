import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { ProposalDetail } from "@/features/meetings/components/proposal-detail"
import { ProposalForm } from "@/features/meetings/components/proposal-form"
import { getMeeting } from "@/features/meetings/queries"
import { getProposal, proposalPeople } from "@/features/meetings/proposal-queries"
import { activeOptions, proposalState } from "@/features/meetings/proposals"
import { defaultTimes, manilaFormTimes } from "@/features/meetings/service"
import { addDays, manilaDay } from "@/lib/format"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Proposed meeting" }

/** Proposal page; `?edit=1` shows the form to Leaders (open or not-scheduled proposals only). */
export default async function ProposalPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings/proposals/[proposalId]">) {
  const { id, proposalId } = await params
  const sp = await searchParams
  const ctx = await requirePermission(id, "meeting.view")
  if (!z.uuid().safeParse(proposalId).success) notFound()
  const p = await getProposal(id, proposalId)
  if (!p) notFound()
  const now = new Date()
  const writable = !ctx.project.archivedAt
  const canManage = writable && can(ctx.role, "meeting.manage")
  const state = proposalState(p, p.options, now)
  const options = activeOptions(p.options)

  if (sp.edit === "1" && canManage && (state === "open" || state === "expired")) {
    const counts: Record<string, number> = {}
    for (const a of p.answers) counts[a.optionId] = (counts[a.optionId] ?? 0) + 1
    const last = options.at(-1)
    const base = defaultTimes(now)
    const nextDay = last ? addDays(manilaDay(last.startsAt), 1) : addDays(base.day, 1)
    return (
      <ProposalForm
        projectId={id}
        proposalId={p.id}
        cancelHref={`/p/${id}/meetings/proposals/${p.id}`}
        existing={options}
        nowMs={now.getTime()}
        answerCounts={counts}
        nextDefault={{ ...base, day: nextDay < base.day ? addDays(base.day, 1) : nextDay }}
        initial={{
          title: p.title,
          options: options.map((o) => ({ key: o.id, id: o.id, ...manilaFormTimes(o) })),
          location: p.location ?? "",
          meetingUrl: p.meetingUrl ?? "",
          agenda: p.agenda,
        }}
      />
    )
  }

  const people = await proposalPeople(id)
  const m = p.meetingId ? await getMeeting(id, p.meetingId) : null
  return (
    <ProposalDetail
      projectId={id}
      p={p}
      state={state}
      options={options}
      answers={p.answers}
      people={people}
      viewerId={ctx.user.id}
      canManage={canManage}
      canRespond={writable && can(ctx.role, "meeting.respond")}
      official={m ? { meetingId: m.id, startsAt: m.startsAt } : null}
      now={now}
    />
  )
}

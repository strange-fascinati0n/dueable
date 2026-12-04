import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"
import { googleFormOption } from "@/features/google-calendar/queries"
import { MeetingForm } from "@/features/meetings/components/meeting-form"
import { duplicateSource } from "@/features/meetings/queries"
import { getProposal, proposalPeople } from "@/features/meetings/proposal-queries"
import {
  busyNames,
  busyWarning,
  makeOfficialError,
  proposalState,
} from "@/features/meetings/proposals"
import { defaultTimes, duplicateTimes, manilaFormTimes } from "@/features/meetings/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Set official meeting" }

const uuid = (v: unknown) => (typeof v === "string" && z.uuid().safeParse(v).success ? v : null)

/**
 * New meeting (Leaders, writable projects). `?from=<id>` = Duplicate (same times, next week);
 * `?proposal=<id>&option=<id>` = Make official (form prefilled from the proposal and that time).
 */
export default async function NewMeetingPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings/new">) {
  const { id } = await params
  const ctx = await requirePermission(id, "meeting.manage")
  if (ctx.project.archivedAt) notFound()
  const sp = await searchParams
  const google = await googleFormOption(ctx.user, null)

  const proposalId = uuid(sp.proposal)
  const optionId = uuid(sp.option)
  if (proposalId) {
    const p = await getProposal(id, proposalId)
    if (!p) notFound()
    const now = new Date()
    const option = p.options.find((o) => o.id === optionId) ?? null
    const proposalHref = `/p/${id}/meetings/proposals/${p.id}`
    // Refused (passed, withdrawn, already official): back to the proposal page, which says why.
    if (!option || makeOfficialError({ state: proposalState(p, p.options, now), option, now })) {
      redirect(proposalHref)
    }
    const people = await proposalPeople(id)
    return (
      <MeetingForm
        projectId={id}
        cancelHref={proposalHref}
        google={google}
        proposal={{
          id: p.id,
          optionId: option.id,
          busyWarning: busyWarning(busyNames(option.id, people, p.answers)),
        }}
        initial={{
          title: p.title,
          ...manilaFormTimes(option),
          location: p.location ?? "",
          meetingUrl: p.meetingUrl ?? "",
          agenda: p.agenda,
        }}
      />
    )
  }

  const from = uuid(sp.from)
  const source = from ? await duplicateSource(id, from) : null
  const times = source ? duplicateTimes(source) : defaultTimes(new Date())
  return (
    <MeetingForm
      projectId={id}
      cancelHref={from && source ? `/p/${id}/meetings/${from}` : `/p/${id}/meetings`}
      google={google}
      initial={{
        title: source?.title ?? "",
        ...times,
        location: source?.location ?? "",
        meetingUrl: source?.meetingUrl ?? "",
        agenda: source?.agenda ?? "",
      }}
    />
  )
}

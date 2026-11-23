import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { z } from "zod"
import { googleFormOption } from "@/features/google-calendar/queries"
import { MeetingForm } from "@/features/meetings/components/meeting-form"
import { duplicateSource } from "@/features/meetings/queries"
import { defaultTimes, duplicateTimes } from "@/features/meetings/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Schedule meeting" }

/** New meeting (Leaders, writable projects). `?from=<id>` = Duplicate (same times, next week). */
export default async function NewMeetingPage({
  params,
  searchParams,
}: PageProps<"/p/[id]/meetings/new">) {
  const { id } = await params
  const ctx = await requirePermission(id, "meeting.manage")
  if (ctx.project.archivedAt) notFound()
  const sp = await searchParams
  const from = typeof sp.from === "string" && z.uuid().safeParse(sp.from).success ? sp.from : null
  const source = from ? await duplicateSource(id, from) : null
  const times = source ? duplicateTimes(source) : defaultTimes(new Date())
  const google = await googleFormOption(ctx.user, null)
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

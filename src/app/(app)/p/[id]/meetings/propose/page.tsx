import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ProposalForm } from "@/features/meetings/components/proposal-form"
import { defaultTimes } from "@/features/meetings/service"
import { addDays } from "@/lib/format"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Propose times" }

/** New proposal (Leaders, writable projects): starts with one time, the next full hour. */
export default async function ProposePage({ params }: PageProps<"/p/[id]/meetings/propose">) {
  const { id } = await params
  const ctx = await requirePermission(id, "meeting.manage")
  if (ctx.project.archivedAt) notFound()
  const now = new Date()
  const first = defaultTimes(now)
  return (
    <ProposalForm
      projectId={id}
      cancelHref={`/p/${id}/meetings`}
      nowMs={now.getTime()}
      nextDefault={{ ...first, day: addDays(first.day, 1) }}
      initial={{
        title: "",
        options: [{ key: "o0", id: null, ...first }],
        location: "",
        meetingUrl: "",
        agenda: "",
      }}
    />
  )
}

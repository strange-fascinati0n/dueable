import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { EmptyState } from "@/components/empty-state"
import { Button } from "@/components/ui/button"
import { projectPeople, teammateNumbers } from "@/features/insights/queries"
import { onTimeText, onTimeTitle, subsText, subsTitle } from "@/features/insights/service"
import { RateForm } from "@/features/peer-review/components/rate-form"
import { myRatings, openRound } from "@/features/peer-review/queries"
import { ARCHIVED_RATE, NONE_OPEN, rateTargets } from "@/features/peer-review/service"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Rate your teammates" }

export default async function RatePage({ params }: PageProps<"/p/[id]/insights/rate">) {
  const { id } = await params
  const ctx = await requirePermission(id, "peerReview.rate")
  const back = `/p/${id}/insights?tab=peer`
  const round = await openRound(id)
  const backButton = (
    <Button asChild variant="outline">
      <Link href={back}>Back to Insights</Link>
    </Button>
  )
  if (!round) return <EmptyState title={NONE_OPEN}>{backButton}</EmptyState>
  if (ctx.project.archivedAt) return <EmptyState title={ARCHIVED_RATE}>{backButton}</EmptyState>

  const now = new Date()
  const people = await projectPeople(id)
  const active = people.filter((p) => p.active)
  const targetIds = rateTargets(active, ctx.user.id)
  const [numbers, mine] = await Promise.all([
    teammateNumbers(id, targetIds, now),
    myRatings(round.id, ctx.user.id),
  ])
  // Only these four numbers per teammate reach a Member, and only while a round is open.
  const teammates = targetIds.map((uid) => {
    const p = active.find((x) => x.userId === uid)!
    const c = numbers.get(uid)!
    const saved = mine.find((r) => r.rateeId === uid)
    return {
      userId: uid,
      name: p.name,
      role: p.role,
      numbers: {
        done: c.done,
        onTime: onTimeText(c),
        onTimeTitle: onTimeTitle(c),
        open: c.open,
        subs: subsText(c),
        subsTitle: subsTitle(c),
      },
      score: saved?.score ?? null,
      comment: saved?.comment ?? "",
    }
  })

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground md:min-h-0"
      >
        <ArrowLeft className="size-4" aria-hidden /> Insights
      </Link>
      <RateForm roundId={round.id} roundTitle={round.title} teammates={teammates} />
    </div>
  )
}

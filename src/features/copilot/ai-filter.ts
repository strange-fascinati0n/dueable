// "Keep my tasks out of the AI" (pure). Everything sent to Cloudflare goes through one of these:
// tasks assigned to an opted-out person, their name and their numbers are dropped before a prompt is
// built. Code-only screens (Early warnings rows, Insights, bells) never use these filters.
// Free text written by people (meeting notes, decisions, minutes, saved Ask Dueable turns) can't be
// filtered by person and is sent as before (said in the Privacy Notice).
import type { ContextInput } from "@/features/assistant/service"
import type { ReportData } from "@/features/reports/service"
import type { ExtractPerson } from "./extract"
import type { ReportExtras } from "./report-draft"
import type { RiskItem } from "./risk"
import type { RiskSentence } from "./risk-ai"

export type OptedOut = ReadonlySet<string>

/** Ask Dueable context without opted-out people's tasks, names, numbers and reviews. */
export function excludeFromContext<T extends Omit<ContextInput, "now">>(
  input: T,
  optedOut: OptedOut,
): T {
  if (!optedOut.size) return input
  const meOut = optedOut.has(input.me.id)
  const keep = (id: string | null | undefined) => !id || !optedOut.has(id)
  return {
    ...input,
    // An empty name is left out of the "You:" line.
    me: meOut ? { ...input.me, name: "" } : input.me,
    tasks: input.tasks.filter((t) => keep(t.assigneeId)),
    people: input.people.filter((p) => keep(p.userId)),
    reviews: input.reviews.filter((r) => keep(r.submitterId)),
    insightRows: input.insightRows.filter((r) => keep(r.userId)),
    // Your own submission status is one of "your numbers".
    deliverables: meOut
      ? input.deliverables.map((d) => ({ ...d, assignedToMe: false, myStatus: null }))
      : input.deliverables,
  }
}

/**
 * Stored brief sentences that may go into the Ask Dueable context: none about an opted-out
 * person's task, and none naming an opted-out person (code sentences name assignees/candidates).
 */
export function aiSafeBriefTexts(
  data: { risks: RiskItem[]; sentences: RiskSentence[] } | null | undefined,
  optedOut: OptedOut,
): string[] {
  if (!data) return []
  if (!optedOut.size) return data.sentences.map((s) => s.text)
  const byKey = new Map(data.risks.map((r) => [r.key, r]))
  const names = outNames(data.risks, optedOut)
  return data.sentences
    .filter((s) => {
      const r = byKey.get(s.key)
      if (!r) return false
      if (r.assigneeId && optedOut.has(r.assigneeId)) return false
      return !names.some((n) => s.text.includes(n))
    })
    .map((s) => s.text)
}

function outNames(risks: RiskItem[], optedOut: OptedOut): string[] {
  const names = new Set<string>()
  for (const r of risks) {
    if (r.assigneeId && r.assigneeName && optedOut.has(r.assigneeId)) names.add(r.assigneeName)
    for (const c of r.candidates) if (optedOut.has(c.userId)) names.add(c.name)
  }
  return [...names].filter((n) => n.trim().length > 0)
}

/** Risks the AI may word: none on an opted-out person's task; opted-out people never candidates. */
export function aiSafeRisks(risks: RiskItem[], optedOut: OptedOut): RiskItem[] {
  if (!optedOut.size) return risks
  return risks
    .filter((r) => !(r.assigneeId && optedOut.has(r.assigneeId)))
    .map((r) => ({ ...r, candidates: r.candidates.filter((c) => !optedOut.has(c.userId)) }))
}

/** One sentence per top risk: the AI's when it wrote one for that risk, else the code sentence. */
export function mergeSentences(
  code: RiskSentence[],
  ai: RiskSentence[],
): { sentences: RiskSentence[]; usedAi: boolean } {
  const byKey = new Map(ai.filter((s) => s.ai).map((s) => [s.key, s]))
  const sentences = code.map((c) => byKey.get(c.key) ?? c)
  return { sentences, usedAi: sentences.some((s) => s.ai) }
}

/** Names listed in the minutes prompt (matching owners in code still uses everyone). */
export function aiSafePeople(people: ExtractPerson[], optedOut: OptedOut): ExtractPerson[] {
  return optedOut.size ? people.filter((p) => !optedOut.has(p.userId)) : people
}

/** Report data for the AI draft: no attendance row, done titles or next deadlines of theirs. */
export function aiSafeReport(
  data: ReportData,
  extras: ReportExtras,
  optedOut: OptedOut,
): { data: ReportData; extras: ReportExtras } {
  if (!optedOut.size) return { data, extras }
  const keep = (id: string | null | undefined) => !id || !optedOut.has(id)
  return {
    data: { ...data, members: data.members.filter((m) => keep(m.userId)) },
    extras: {
      doneTitles: extras.doneTitles.filter((_, i) => keep(extras.doneAssigneeIds?.[i])),
      doneAssigneeIds: extras.doneAssigneeIds?.filter((id) => keep(id)),
      next: extras.next.filter((n) => keep(n.assigneeId)),
    },
  }
}

// Report summary draft (server only; called from actions after the permission checks). Facts from
// the report's own role-filtered data; the model writes prose; any number not in the facts rejects
// the draft and the code-only summary is used (decision 74).
import { AllocationExhausted, runModel } from "@/features/assistant/client"
import { markAppFull } from "@/features/assistant/queries"
import { neuronsFor, usageDays } from "@/features/assistant/service"
import { displayName } from "@/features/profile/service"
import { optedOutIn } from "@/features/privacy/queries"
import { loadReport } from "@/features/reports/queries"
import { type DayRange, rangeBounds } from "@/features/reports/service"
import type { ReportTemplate } from "@/server/db/schema"
import type { ProjectContext } from "@/server/project-access"
import { aiSafeReport } from "./ai-filter"
import { aiConfig, blockFor, recordCopilotUse, reportExtras } from "./queries"
import {
  buildReportFacts,
  checkDraft,
  codeSummary,
  DRAFT_SCHEMA,
  draftMessages,
  factsText,
  mockDraftReply,
} from "./report-draft"

export type DraftResponse = { kind: "ai" | "basic"; text: string; resting: boolean }

export async function draftSummary(
  ctx: ProjectContext,
  range: DayRange,
  template: ReportTemplate,
  now: Date,
): Promise<DraftResponse> {
  const projectId = ctx.project.id
  const days = usageDays(now)
  const [data, extras] = await Promise.all([
    loadReport({
      projectId,
      projectName: ctx.project.name,
      title: "",
      range,
      template,
      preparedBy: displayName(ctx.user),
      notes: { highlights: null, problems: null, nextSteps: null },
      now,
    }),
    reportExtras(projectId, rangeBounds(range), days.manila),
  ])
  const facts = buildReportFacts(data, extras, now)
  const basic = (resting: boolean): DraftResponse => ({
    kind: "basic",
    text: codeSummary(facts),
    resting,
  })
  const { block } = await blockFor(ctx, "draft", days)
  if (block) return basic(true)
  // The AI gets facts without opted-out people's rows; the code-only summary keeps them.
  const safe = aiSafeReport(data, extras, await optedOutIn(projectId))
  const text = factsText(buildReportFacts(safe.data, safe.extras, now))
  try {
    const result = await runModel(aiConfig(), draftMessages(text), fetch, {
      schema: DRAFT_SCHEMA,
      maxTokens: 900,
      mock: mockDraftReply,
    })
    await recordCopilotUse(projectId, "draft", days, neuronsFor(result.usage))
    const draft = checkDraft(result.response, text)
    // Rejected (invented number, malformed, too long) → the code-only summary.
    return draft ? { kind: "ai", text: draft, resting: false } : basic(false)
  } catch (e) {
    if (e instanceof AllocationExhausted) await markAppFull(days.utc)
    console.error("[copilot] report draft fell back to code-only", projectId)
    return basic(true)
  }
}

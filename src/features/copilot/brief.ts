// Risk brief generation (server only; called from actions). Facts by code, words by AI.
import { AllocationExhausted, runModel } from "@/features/assistant/client"
import { markAppFull } from "@/features/assistant/queries"
import { neuronsFor, usageDays } from "@/features/assistant/service"
import { optedOutIn } from "@/features/privacy/queries"
import type { ProjectContext } from "@/server/project-access"
import { aiSafeRisks, mergeSentences } from "./ai-filter"
import {
  aiConfig,
  blockFor,
  claimBrief,
  loadRiskInputs,
  recordCopilotUse,
  saveBrief,
} from "./queries"
import { computeRisks, TOP_RISKS } from "./risk"
import { codeSentences, RISK_SCHEMA, riskFacts, riskMessages, riskSentences } from "./risk-ai"

/** Dev mock reply (token "mock"): one plain sentence per risk id. */
function mockRiskReply(messages: { content: string }[]) {
  const ids = [...(messages[0]?.content ?? "").matchAll(/^- (R\d+) \| ([^|]+)\|/gm)]
  return {
    items: ids.map(([, id, label]) => ({
      id,
      text: `(Mock) ${label.trim()} is at risk of delay.`,
      action: "Suggested: check in on a start date.",
    })),
  }
}

/**
 * Generate today's brief. `force` = a Leader's manual Refresh; otherwise only the first request of
 * the day (claim) generates. Falls back to code-only sentences when AI is unavailable.
 * Returns true when a new brief was written.
 */
export async function generateBrief(ctx: ProjectContext, force: boolean): Promise<boolean> {
  const now = new Date()
  const days = usageDays(now)
  const projectId = ctx.project.id
  const inputs = await loadRiskInputs(ctx, now)
  const risks = computeRisks({ ...inputs, today: days.manila })
  const base = { risks, sentences: codeSentences(risks, now) }
  if (!force && !(await claimBrief(projectId, days.manila, base))) return false
  if (!risks.length) {
    await saveBrief(projectId, days.manila, base, false)
    return true
  }
  const { block } = await blockFor(ctx, "risk", days)
  if (block) {
    await saveBrief(projectId, days.manila, { ...base, resting: block !== "off" }, false)
    return true
  }
  // Opted-out people's tasks aren't sent; their risks keep the code sentence.
  const aiRisks = aiSafeRisks(risks.slice(0, TOP_RISKS), await optedOutIn(projectId))
  if (!aiRisks.length) {
    await saveBrief(projectId, days.manila, base, false)
    return true
  }
  const facts = riskFacts(aiRisks, days.manila)
  try {
    const result = await runModel(aiConfig(), riskMessages(facts.text), fetch, {
      schema: RISK_SCHEMA,
      maxTokens: 500,
      mock: mockRiskReply,
    })
    await recordCopilotUse(projectId, "risk", days, neuronsFor(result.usage))
    const out = mergeSentences(
      base.sentences,
      riskSentences(result.response, aiRisks, now).sentences,
    )
    await saveBrief(projectId, days.manila, { risks, sentences: out.sentences }, out.usedAi)
  } catch (e) {
    if (e instanceof AllocationExhausted) await markAppFull(days.utc)
    console.error("[copilot] risk brief fell back to code-only", projectId)
    await saveBrief(projectId, days.manila, { ...base, resting: true }, false)
  }
  return true
}

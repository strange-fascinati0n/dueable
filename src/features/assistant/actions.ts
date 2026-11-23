"use server"

import { env } from "@/env"
import { homeTasks } from "@/features/home/queries"
import { listMeetings } from "@/features/meetings/queries"
import { listDeliverables } from "@/features/submissions/queries"
import { listPhases } from "@/features/timeline/queries"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { getSession } from "@/server/authz"
import { requireProjectAction } from "@/server/project-access"
import { AllocationExhausted, runModel } from "./client"
import { loadAssistantData, loadCounts, markAppFull, recordUse, type Who } from "./queries"
import { askInput, statusInput } from "./schema"
import {
  assistantEnabled,
  type Blocked,
  buildContext,
  buildMessages,
  dailyLimit,
  isEmptyForAssistant,
  limitState,
  neuronsFor,
  parseModelOutput,
  remaining,
  resolveSuggestions,
  type Suggestion,
  TEXT,
  usageDays,
} from "./service"

export type AssistantStatus = {
  limit: number
  remaining: number
  isDemo: boolean
  blocked: Blocked | null
  empty: boolean
}

export type AskResult =
  | { kind: "answer"; answer: string; suggestions: Suggestion[]; remaining: number }
  | { kind: "blocked"; blocked: Blocked; remaining: number }

async function begin(projectId: string) {
  const ctx = await requireProjectAction(projectId, "assistant.ask")
  if (!assistantEnabled(env)) throw new ActionError(TEXT.off)
  const isDemo = Boolean(ctx.user.isDemo)
  // The shared demo account is counted per browser session (Better Auth session id).
  const sessionId = isDemo ? ((await getSession())?.session.id ?? null) : null
  if (isDemo && !sessionId) throw new ActionError("Please sign in again.", "/sign-in")
  const who: Who = { userId: ctx.user.id, sessionId }
  return { ctx, isDemo, who }
}

/** Remaining questions, limit state and whether the project has anything to ask about. */
export async function getAssistantStatus(input: {
  projectId: string
}): Promise<ActionResult<AssistantStatus>> {
  return runAction(async () => {
    const { projectId } = statusInput.parse(input)
    const { ctx, isDemo, who } = await begin(projectId)
    const now = new Date()
    const viewer = { id: ctx.user.id, role: ctx.role }
    const [counts, tasks, deliverables, meetings, phases] = await Promise.all([
      loadCounts(who, usageDays(now)),
      homeTasks(projectId),
      listDeliverables(projectId, viewer),
      listMeetings(projectId, ctx.user.id),
      listPhases(projectId),
    ])
    return {
      limit: dailyLimit(isDemo),
      remaining: remaining(isDemo, counts.used),
      isDemo,
      blocked: limitState({ isDemo, ...counts }),
      empty: isEmptyForAssistant({ tasks, deliverables, meetings, phases }),
    }
  })
}

/**
 * Answer one question about the current project. Read-only: the context is rebuilt here from the
 * viewer's role-filtered data (never taken from the client); only a per-day count is stored.
 */
export async function askAssistant(input: {
  projectId: string
  question: string
  history: { role: "user" | "assistant"; text: string }[]
}): Promise<ActionResult<AskResult>> {
  return runAction(async () => {
    const parsed = askInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Ask a question of up to 500 characters.")
    const { projectId, question, history } = parsed.data
    const { ctx, isDemo, who } = await begin(projectId)
    const now = new Date()
    const days = usageDays(now)

    const counts = await loadCounts(who, days)
    const blocked = limitState({ isDemo, ...counts })
    if (blocked) return { kind: "blocked", blocked, remaining: remaining(isDemo, counts.used) }

    const data = await loadAssistantData(ctx, now)
    const { text, refs } = buildContext({ ...data, now })
    let result
    try {
      result = await runModel(
        { accountId: env.CLOUDFLARE_ACCOUNT_ID!.trim(), token: env.CLOUDFLARE_AI_TOKEN!.trim() },
        buildMessages(text, history, question),
      )
    } catch (e) {
      if (e instanceof AllocationExhausted) {
        await markAppFull(days.utc)
        return { kind: "blocked", blocked: "app", remaining: remaining(isDemo, counts.used) }
      }
      throw new ActionError(TEXT.error)
    }
    const out = parseModelOutput(result.response)
    await recordUse(who, days, neuronsFor(result.usage))
    return {
      kind: "answer",
      answer: out.answer,
      suggestions: resolveSuggestions(out.targets, refs),
      remaining: remaining(isDemo, counts.used + 1),
    }
  })
}

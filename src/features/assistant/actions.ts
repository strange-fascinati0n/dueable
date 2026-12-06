"use server"

import { env } from "@/env"
import { homeTasks } from "@/features/home/queries"
import { listMeetings } from "@/features/meetings/queries"
import { listDeliverables } from "@/features/submissions/queries"
import { excludeFromContext } from "@/features/copilot/ai-filter"
import { getPrefs, optedOutIn } from "@/features/privacy/queries"
import { listPhases } from "@/features/timeline/queries"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { getSession } from "@/server/authz"
import { requireProjectAction } from "@/server/project-access"
import { AllocationExhausted, runModel } from "./client"
import {
  clearHistory,
  type HistoryMessage,
  lastTurns,
  loadAssistantData,
  loadCounts,
  loadHistory,
  markAppFull,
  purgeAll,
  purgeOwn,
  recordUse,
  saveExchange,
  type Who,
} from "./queries"
import { askInput, historyInput, statusInput } from "./schema"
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
  purgeCutoff,
  remaining,
  resolveSuggestions,
  type Suggestion,
  TEXT,
  turnsForModel,
  usageDays,
} from "./service"

export type AssistantStatus = {
  limit: number
  remaining: number
  isDemo: boolean
  blocked: Blocked | null
  empty: boolean
  /** The viewer keeps their tasks out of the AI (Account › Privacy). */
  keptOut: boolean
}

export type AskResult =
  | {
      kind: "answer"
      answer: string
      suggestions: Suggestion[]
      remaining: number
      /** Saved message ids (null for the demo, which saves nothing). */
      ids: { question: string; answer: string } | null
    }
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
    const [counts, tasks, deliverables, meetings, phases, prefs] = await Promise.all([
      loadCounts(who, usageDays(now)),
      homeTasks(projectId),
      listDeliverables(projectId, viewer),
      listMeetings(projectId, ctx.user.id),
      listPhases(projectId),
      getPrefs(ctx.user.id),
    ])
    return {
      limit: dailyLimit(isDemo),
      remaining: remaining(isDemo, counts.used),
      isDemo,
      blocked: limitState({ isDemo, ...counts }),
      empty: isEmptyForAssistant({ tasks, deliverables, meetings, phases }),
      keptOut: prefs.aiOptOut,
    }
  })
}

/**
 * Answer one question about the current project. Answer-only: the context is rebuilt here from
 * the viewer's role-filtered data (never taken from the client). A successful question and its
 * answer are saved to the person's own history (not for the demo) with the daily counts.
 */
export async function askAssistant(input: {
  projectId: string
  question: string
}): Promise<ActionResult<AskResult>> {
  return runAction(async () => {
    const parsed = askInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Ask a question of up to 500 characters.")
    const { projectId, question } = parsed.data
    const { ctx, isDemo, who } = await begin(projectId)
    const now = new Date()
    const days = usageDays(now)

    const counts = await loadCounts(who, days)
    const blocked = limitState({ isDemo, ...counts })
    if (blocked) return { kind: "blocked", blocked, remaining: remaining(isDemo, counts.used) }

    // Earlier turns come from this person's saved history, never from the browser (demo: none).
    // People who keep their tasks out of the AI are filtered out before the prompt is built.
    const optedOut = await optedOutIn(projectId)
    const [data, saved] = await Promise.all([
      loadAssistantData(ctx, now, optedOut),
      isDemo ? Promise.resolve([]) : lastTurns(ctx.user.id, projectId),
    ])
    const { text, refs } = buildContext({ ...excludeFromContext(data, optedOut), now })
    let result
    try {
      result = await runModel(
        { accountId: env.CLOUDFLARE_ACCOUNT_ID!.trim(), token: env.CLOUDFLARE_AI_TOKEN!.trim() },
        buildMessages(text, turnsForModel(saved), question),
      )
    } catch (e) {
      if (e instanceof AllocationExhausted) {
        await markAppFull(days.utc)
        return { kind: "blocked", blocked: "app", remaining: remaining(isDemo, counts.used) }
      }
      throw new ActionError(TEXT.error)
    }
    const out = parseModelOutput(result.response)
    const suggestions = resolveSuggestions(out.targets, refs)
    const [dayQuestions, ids] = await Promise.all([
      recordUse(who, days, neuronsFor(result.usage)),
      isDemo
        ? Promise.resolve(null)
        : saveExchange(ctx.user.id, projectId, question, out.answer, suggestions, now),
    ])
    // App-wide 90-day sweep, once per UTC day (no cron): after the day's first question.
    if (dayQuestions === 1) {
      await purgeAll(purgeCutoff(now)).catch(() => console.error("[assistant] purge failed"))
    }
    return {
      kind: "answer",
      answer: out.answer,
      suggestions,
      remaining: remaining(isDemo, counts.used + 1),
      ids: ids ? { question: ids.questionId, answer: ids.answerId } : null,
    }
  })
}

/**
 * This person's saved conversation in the project, a page at a time (oldest → newest). The first
 * page also deletes their own messages older than 90 days. The demo has no history.
 */
export async function getAssistantHistory(input: {
  projectId: string
  before?: string
}): Promise<ActionResult<{ messages: HistoryMessage[]; more: boolean }>> {
  return runAction(async () => {
    const { projectId, before } = historyInput.parse(input)
    const { ctx, isDemo } = await begin(projectId)
    if (isDemo) return { messages: [], more: false }
    if (!before) await purgeOwn(ctx.user.id, projectId, purgeCutoff(new Date()))
    return loadHistory(ctx.user.id, projectId, before)
  })
}

/** "Clear my history": deletes only the signed-in person's messages in this project. */
export async function clearAssistantHistory(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = statusInput.parse(input)
    const { ctx, isDemo } = await begin(projectId)
    if (isDemo) throw new ActionError(TEXT.demoNote)
    await clearHistory(ctx.user.id, projectId)
  })
}

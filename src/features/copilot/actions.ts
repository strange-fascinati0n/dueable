"use server"

import { and, eq, isNull, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { AllocationExhausted, runModel } from "@/features/assistant/client"
import { markAppFull } from "@/features/assistant/queries"
import { neuronsFor, usageDays } from "@/features/assistant/service"
import { MAX_MINUTES } from "@/features/meetings/service"
import { displayName } from "@/features/profile/service"
import { loadReport } from "@/features/reports/queries"
import { rangeInput } from "@/features/reports/schema"
import { rangeBounds } from "@/features/reports/service"
import { afterTaskCreated, assertAssignable, insertTask } from "@/features/tasks/create"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import { meeting, projectMember, user } from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { refreshesLeft } from "./budget"
import { generateBrief } from "./brief"
import {
  appendDecisions,
  EXTRACT_SCHEMA,
  extractMessages,
  type ExtractPerson,
  type ExtractResult,
  fromMeetingLine,
  MAX_DECISION,
  MAX_ITEMS,
  MAX_NOTES,
  MAX_TITLE,
  mockExtractReply,
  parseExtract,
} from "./extract"
import {
  addDismissal,
  aiConfig,
  blockFor,
  loadBrief,
  recordCopilotUse,
  reportExtras,
  usageFor,
} from "./queries"
import {
  buildReportFacts,
  checkDraft,
  codeSummary,
  DRAFT_SCHEMA,
  draftMessages,
  factsText,
  mockDraftReply,
} from "./report-draft"

const projectInput = z.object({ projectId: z.uuid() })
const dismissInput = z.object({
  projectId: z.uuid(),
  key: z.string().regex(/^(task|deliverable):[0-9a-f-]{36}$/),
})

/**
 * First Leader/Adviser visit of the day: generate today's brief once (later calls are no-ops).
 * Archived projects never call the model.
 */
export async function ensureRiskBrief(input: {
  projectId: string
}): Promise<ActionResult<{ changed: boolean }>> {
  return runAction(async () => {
    const { projectId } = projectInput.parse(input)
    const ctx = await requireProjectAction(projectId, "copilot.risks.view")
    if (ctx.project.archivedAt) return { changed: false }
    const day = usageDays(new Date()).manila
    if (await loadBrief(projectId, day)) return { changed: false }
    return { changed: await generateBrief(ctx, false) }
  })
}

/** Leader's manual Refresh (3 a day; demo 1). */
export async function refreshRiskBrief(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = projectInput.parse(input)
    const ctx = await requireProjectAction(projectId, "copilot.risks.act")
    const days = usageDays(new Date())
    const { used } = await usageFor(projectId, "risk", days)
    if (refreshesLeft(Boolean(ctx.project.isDemo), used) <= 0) {
      throw new ActionError("No refreshes left today. The list updates again tomorrow.")
    }
    await generateBrief(ctx, true)
    revalidatePath(`/p/${projectId}`, "layout")
  })
}

/** "Dismiss for today" (per person; nothing about the task changes). */
export async function dismissRisk(input: {
  projectId: string
  key: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const parsed = dismissInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Please try again.")
    const ctx = await requireProjectAction(parsed.data.projectId, "copilot.risks.act")
    await addDismissal(ctx.project.id, ctx.user.id, usageDays(new Date()).manila, parsed.data.key)
    revalidatePath(`/p/${ctx.project.id}`, "layout")
  })
}

// --- Meeting notes → action items -------------------------------------------------------

const extractInput = z.object({
  projectId: z.uuid(),
  meetingId: z.uuid(),
  /** Pasted notes; omitted = use the saved minutes. */
  notes: z.string().max(MAX_NOTES).optional(),
})

export type ExtractResponse =
  | { kind: "ok"; result: ExtractResult }
  | { kind: "empty" }
  | { kind: "resting" }
  | { kind: "noNotes" }

async function meetingFor(projectId: string, meetingId: string) {
  const [m] = await db
    .select({
      id: meeting.id,
      title: meeting.title,
      startsAt: meeting.startsAt,
      minutes: meeting.minutes,
      cancelledAt: meeting.cancelledAt,
    })
    .from(meeting)
    .where(
      and(eq(meeting.id, meetingId), eq(meeting.projectId, projectId), isNull(meeting.archivedAt)),
    )
  if (!m) throw new ActionError("That meeting no longer exists.")
  return m
}

/** Active Leaders/Members with nickname + Google name (for matching owners). */
async function extractPeople(projectId: string): Promise<ExtractPerson[]> {
  const rows = await db
    .select({ userId: projectMember.userId, name: user.name, nickname: user.nickname })
    .from(projectMember)
    .innerJoin(user, eq(user.id, projectMember.userId))
    .where(
      and(
        eq(projectMember.projectId, projectId),
        isNull(projectMember.removedAt),
        ne(projectMember.role, "adviser"),
      ),
    )
  return rows.map((r) => ({
    userId: r.userId,
    name: displayName({ name: r.name, nickname: r.nickname }),
    fullName: r.name,
  }))
}

/**
 * "Find action items": the only place minutes go to the AI, and only on this click. Nothing is
 * saved here; the Leader reviews the list and confirms.
 */
export async function extractActionItems(input: {
  projectId: string
  meetingId: string
  notes?: string
}): Promise<ActionResult<ExtractResponse>> {
  return runAction(async () => {
    const parsed = extractInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Keep the notes under 10,000 characters.")
    const { projectId, meetingId } = parsed.data
    await requireProjectAction(projectId, "meeting.manage")
    const ctx = await requireProjectAction(projectId, "copilot.extract")
    const m = await meetingFor(projectId, meetingId)
    const notes = (parsed.data.notes ?? m.minutes).trim()
    if (!notes) return { kind: "noNotes" }
    const now = new Date()
    const days = usageDays(now)
    const { block } = await blockFor(ctx, "extract", days)
    if (block) return { kind: "resting" }
    const people = await extractPeople(projectId)
    let raw: unknown
    try {
      const result = await runModel(
        aiConfig(),
        extractMessages(notes, people, days.manila),
        fetch,
        {
          schema: EXTRACT_SCHEMA,
          maxTokens: 1_200,
          mock: mockExtractReply,
        },
      )
      await recordCopilotUse(projectId, "extract", days, neuronsFor(result.usage))
      raw = result.response
    } catch (e) {
      if (e instanceof AllocationExhausted) await markAppFull(days.utc)
      console.error("[copilot] extract fell back to manual", meetingId)
      return { kind: "resting" }
    }
    const result = parseExtract(raw, people, days.manila)
    if (!result) return { kind: "resting" }
    if (!result.items.length && !result.decisions.length) return { kind: "empty" }
    return { kind: "ok", result }
  })
}

const confirmInput = z.object({
  projectId: z.uuid(),
  meetingId: z.uuid(),
  decisions: z.array(z.string().trim().max(MAX_DECISION)).max(MAX_ITEMS),
  addDecisions: z.boolean(),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1, "Give every task a title.").max(MAX_TITLE),
        assigneeId: z.uuid().nullable(),
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable(),
      }),
    )
    .max(MAX_ITEMS),
})

/** Confirm: create the checked tasks (To do, normal notifications) and append decisions. */
export async function confirmExtract(input: unknown): Promise<ActionResult<{ count: number }>> {
  return runAction(async () => {
    const parsed = confirmInput.safeParse(input)
    if (!parsed.success) {
      throw new ActionError(parsed.error.issues[0]?.message ?? "Please check the list.")
    }
    const v = parsed.data
    await requireProjectAction(v.projectId, "meeting.manage")
    await requireProjectAction(v.projectId, "copilot.extract")
    const ctx = await requireProjectAction(v.projectId, "task.create")
    const m = await meetingFor(v.projectId, v.meetingId)
    for (const it of v.items) await assertAssignable(ctx, it.assigneeId)
    const now = new Date()
    const description = fromMeetingLine(m.title, m.startsAt, now)
    const decisions = v.addDecisions ? v.decisions.filter(Boolean) : []
    const minutes = appendDecisions(m.minutes, decisions)
    if (minutes.length > MAX_MINUTES) {
      throw new ActionError("The minutes would go over 10,000 characters. Shorten the decisions.")
    }
    const data = v.items.map((it) => ({
      title: it.title,
      assigneeId: it.assigneeId,
      dueDate: it.dueDate,
      priority: "medium" as const,
      status: "todo" as const,
      description,
      sourceMeetingId: m.id,
    }))
    const created = await db.transaction(async (tx) => {
      const rows = []
      for (const d of data) rows.push(await insertTask(tx, ctx, d))
      if (decisions.length) {
        await tx.update(meeting).set({ minutes }).where(eq(meeting.id, m.id))
      }
      return rows
    })
    for (let i = 0; i < created.length; i++) await afterTaskCreated(ctx, created[i], data[i])
    revalidatePath(`/p/${v.projectId}`, "layout")
    return { count: created.length }
  })
}

// --- Report draft ------------------------------------------------------------------------

export type DraftResponse = { kind: "ai" | "basic"; text: string; resting: boolean }

/**
 * "Draft summary with AI": facts from the report's own role-filtered data for this range and
 * template; the model writes prose; any number not in the facts rejects the draft (code-only).
 * Nothing is saved here.
 */
export async function draftReportSummary(input: unknown): Promise<ActionResult<DraftResponse>> {
  return runAction(async () => {
    const parsed = rangeInput.safeParse(input)
    if (!parsed.success) {
      throw new ActionError(parsed.error.issues[0]?.message ?? "Pick a valid period first.")
    }
    const v = parsed.data
    await requireProjectAction(v.projectId, "report.manage")
    const ctx = await requireProjectAction(v.projectId, "copilot.reportDraft")
    const now = new Date()
    const days = usageDays(now)
    const range = { from: v.from, to: v.to }
    const [data, extras] = await Promise.all([
      loadReport({
        projectId: v.projectId,
        projectName: ctx.project.name,
        title: "",
        range,
        template: v.template,
        preparedBy: displayName(ctx.user),
        notes: { highlights: null, problems: null, nextSteps: null },
        now,
      }),
      reportExtras(v.projectId, rangeBounds(range), days.manila),
    ])
    const facts = buildReportFacts(data, extras, now)
    const basic = (resting: boolean): DraftResponse => ({
      kind: "basic",
      text: codeSummary(facts),
      resting,
    })
    const { block } = await blockFor(ctx, "draft", days)
    if (block) return basic(true)
    const text = factsText(facts)
    try {
      const result = await runModel(aiConfig(), draftMessages(text), fetch, {
        schema: DRAFT_SCHEMA,
        maxTokens: 900,
        mock: mockDraftReply,
      })
      await recordCopilotUse(v.projectId, "draft", days, neuronsFor(result.usage))
      const draft = checkDraft(result.response, text)
      // Rejected (invented number, malformed, too long) → the code-only summary.
      return draft ? { kind: "ai", text: draft, resting: false } : basic(false)
    } catch (e) {
      if (e instanceof AllocationExhausted) await markAppFull(days.utc)
      console.error("[copilot] report draft fell back to code-only", v.projectId)
      return basic(true)
    }
  })
}

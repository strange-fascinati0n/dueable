"use server"

import { env } from "@/env"
import { isReadOnly } from "@/features/maintenance/service"
import { and, eq, isNull, max, ne, sql } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { AllocationExhausted, runModel } from "@/features/assistant/client"
import { markAppFull } from "@/features/assistant/queries"
import { neuronsFor, usageDays } from "@/features/assistant/service"
import {
  decisionText,
  MAX_DECISIONS_PER_MEETING,
  TOO_MANY_DECISIONS,
} from "@/features/meetings/schema"
import { MAX_MINUTES, meetingPhase } from "@/features/meetings/service"
import { displayName } from "@/features/profile/service"
import { optedOutIn } from "@/features/privacy/queries"
import { rangeInput } from "@/features/reports/schema"
import { generatedRange, generatedTitle } from "@/features/reports/service"
import { afterTaskCreated, assertAssignable, insertTask } from "@/features/tasks/create"
import { manilaDay } from "@/lib/format"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { db } from "@/server/db"
import {
  meeting,
  meetingActionItem,
  meetingDecision,
  projectMember,
  report,
  user,
} from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { aiSafePeople } from "./ai-filter"
import { refreshesLeft } from "./budget"
import { generateBrief } from "./brief"
import {
  EXTRACT_SCHEMA,
  extractMessages,
  type ExtractPerson,
  type ExtractResult,
  fromMeetingLine,
  MAX_ITEMS,
  MAX_NOTES,
  MAX_TITLE,
  mockExtractReply,
  parseExtract,
} from "./extract"
import { addDismissal, aiConfig, blockFor, loadBrief, recordCopilotUse, usageFor } from "./queries"
import { type DraftResponse, draftSummary } from "./summary"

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
    if (ctx.project.archivedAt || isReadOnly(env)) return { changed: false }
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

// --- Generate minutes with AI ----------------------------------------------------------------

const extractInput = z.object({
  projectId: z.uuid(),
  meetingId: z.uuid(),
  notes: z.string().max(MAX_NOTES),
})

export type ExtractResponse = { kind: "ok"; result: ExtractResult } | { kind: "resting" }

const ENDED_ONLY = "Minutes can be generated once the meeting has ended."

async function meetingFor(projectId: string, meetingId: string) {
  const [m] = await db
    .select({
      id: meeting.id,
      title: meeting.title,
      startsAt: meeting.startsAt,
      endsAt: meeting.endsAt,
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

/** Ended, not cancelled. */
function assertEnded(m: { startsAt: Date; endsAt: Date; cancelledAt: Date | null }, now: Date) {
  if (meetingPhase(m, now) !== "past") throw new ActionError(ENDED_ONLY)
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
 * "Generate": the only place notes go to the AI, and only on this click (the pasted notes,
 * members' names, the meeting date). Nothing is saved here; the Leader reviews and saves.
 * Resting, error, or a draft that fails the checks → the sheet shows the notes and manual rows.
 */
export async function generateMinutes(input: {
  projectId: string
  meetingId: string
  notes: string
}): Promise<ActionResult<ExtractResponse>> {
  return runAction(async () => {
    const parsed = extractInput.safeParse(input)
    if (!parsed.success) throw new ActionError("Keep the notes under 10,000 characters.")
    const { projectId, meetingId } = parsed.data
    await requireProjectAction(projectId, "meeting.manage")
    const ctx = await requireProjectAction(projectId, "copilot.extract")
    const m = await meetingFor(projectId, meetingId)
    const now = new Date()
    assertEnded(m, now)
    const notes = parsed.data.notes.trim()
    if (!notes) throw new ActionError("Paste or type your notes first.")
    const days = usageDays(now)
    const { block } = await blockFor(ctx, "extract", days)
    if (block) return { kind: "resting" }
    const people = await extractPeople(projectId)
    let raw: unknown
    try {
      const result = await runModel(
        aiConfig(),
        // Opted-out people's names aren't listed; matching owners below still uses everyone.
        extractMessages(
          notes,
          aiSafePeople(people, await optedOutIn(projectId)),
          days.manila,
          manilaDay(m.startsAt),
        ),
        fetch,
        { schema: EXTRACT_SCHEMA, maxTokens: 1_800, mock: mockExtractReply },
      )
      await recordCopilotUse(projectId, "extract", days, neuronsFor(result.usage))
      raw = result.response
    } catch (e) {
      if (e instanceof AllocationExhausted) await markAppFull(days.utc)
      console.error("[copilot] minutes fell back to manual", meetingId)
      return { kind: "resting" }
    }
    const result = parseExtract(raw, notes, people, days.manila)
    if (!result) {
      console.error("[copilot] minutes draft rejected", meetingId)
      return { kind: "resting" }
    }
    return { kind: "ok", result }
  })
}

const saveInput = z.object({
  projectId: z.uuid(),
  meetingId: z.uuid(),
  minutes: z.string().max(MAX_MINUTES, "Keep the minutes under 10,000 characters."),
  /** True when this text came from the AI draft (kept for the decisions it saves). */
  aiAssisted: z.boolean(),
  decisions: z.array(decisionText).max(MAX_ITEMS),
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

export type SaveMinutesResult = {
  decisions: number
  tasks: number
  /** The minutes this save replaced (for Undo), or null when there were none / unchanged. */
  previous: string | null
}

/**
 * "Save all": replace the minutes, add the checked decisions, create the checked tasks (To do,
 * normal notifications) with an action item linked to each, in one transaction.
 */
export async function saveGeneratedMinutes(
  input: unknown,
): Promise<ActionResult<SaveMinutesResult>> {
  return runAction(async () => {
    const parsed = saveInput.safeParse(input)
    if (!parsed.success) {
      throw new ActionError(parsed.error.issues[0]?.message ?? "Please check the list.")
    }
    const v = parsed.data
    await requireProjectAction(v.projectId, "meeting.manage")
    await requireProjectAction(v.projectId, "copilot.extract")
    await requireProjectAction(v.projectId, "meeting.decisions")
    const ctx = await requireProjectAction(v.projectId, "task.create")
    const m = await meetingFor(v.projectId, v.meetingId)
    const now = new Date()
    assertEnded(m, now)
    for (const it of v.items) await assertAssignable(ctx, it.assigneeId)
    const minutes = v.minutes.trim()
    const previous = m.minutes.trim() && m.minutes.trim() !== minutes ? m.minutes : null
    const description = fromMeetingLine(m.title, m.startsAt, now)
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
      await tx.update(meeting).set({ minutes }).where(eq(meeting.id, m.id))
      if (v.decisions.length) {
        const [{ top, count }] = await tx
          .select({ top: max(meetingDecision.position), count: sql<number>`count(*)::int` })
          .from(meetingDecision)
          .where(and(eq(meetingDecision.meetingId, m.id), isNull(meetingDecision.archivedAt)))
        if (count + v.decisions.length > MAX_DECISIONS_PER_MEETING) {
          throw new ActionError(TOO_MANY_DECISIONS)
        }
        await tx.insert(meetingDecision).values(
          v.decisions.map((text, i) => ({
            projectId: v.projectId,
            meetingId: m.id,
            text,
            position: (top ?? -1) + 1 + i,
            aiAssisted: v.aiAssisted,
            createdById: ctx.user.id,
          })),
        )
      }
      const rows = []
      const [{ top: itemTop }] = await tx
        .select({ top: max(meetingActionItem.position) })
        .from(meetingActionItem)
        .where(eq(meetingActionItem.meetingId, m.id))
      for (let i = 0; i < data.length; i++) {
        const row = await insertTask(tx, ctx, data[i])
        // Shown under the meeting's Action items, already linked (locked) to its task.
        await tx.insert(meetingActionItem).values({
          meetingId: m.id,
          text: data[i].title,
          assigneeId: data[i].assigneeId,
          dueDate: data[i].dueDate,
          taskId: row.id,
          position: (itemTop ?? -1) + 1 + i,
        })
        rows.push(row)
      }
      return rows
    })
    for (let i = 0; i < created.length; i++) await afterTaskCreated(ctx, created[i], data[i])
    revalidatePath(`/p/${v.projectId}`, "layout")
    return { decisions: v.decisions.length, tasks: created.length, previous }
  })
}

// --- Report draft ------------------------------------------------------------------------

export type { DraftResponse }

/**
 * "Draft summary with AI" on the report form. Nothing is saved here.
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
    return draftSummary(ctx, { from: v.from, to: v.to }, v.template, new Date())
  })
}

export type GeneratedReport = { id: string; existed: boolean; resting: boolean }

/**
 * "Generate progress report": this week (Mon → today, Manila; on a Monday, last full week),
 * Adviser template, AI summary (code-only if resting), saved unreviewed. A second click in the same
 * week opens the existing one (any live Adviser report starting that Monday).
 */
export async function generateProgressReport(input: {
  projectId: string
}): Promise<ActionResult<GeneratedReport>> {
  return runAction(async () => {
    const { projectId } = projectInput.parse(input)
    await requireProjectAction(projectId, "report.manage")
    const ctx = await requireProjectAction(projectId, "copilot.reportDraft")
    const now = new Date()
    const range = generatedRange(now)
    const [existing] = await db
      .select({ id: report.id })
      .from(report)
      .where(
        and(
          eq(report.projectId, projectId),
          eq(report.template, "adviser"),
          eq(report.startDate, range.from),
          isNull(report.archivedAt),
        ),
      )
      .limit(1)
    if (existing) return { id: existing.id, existed: true, resting: false }
    const draft = await draftSummary(ctx, range, "adviser", now)
    const [row] = await db
      .insert(report)
      .values({
        projectId,
        title: generatedTitle(range),
        startDate: range.from,
        endDate: range.to,
        template: "adviser",
        summary: draft.text,
        summaryAiAssisted: draft.kind === "ai",
        summaryById: null,
        createdById: ctx.user.id,
      })
      .returning({ id: report.id })
    revalidatePath(`/p/${projectId}`, "layout")
    return { id: row.id, existed: false, resting: draft.kind === "basic" }
  })
}

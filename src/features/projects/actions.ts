"use server"

import { and, count, eq, gte, isNull, ne } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { recordActivity } from "@/features/activity/record"
import { type ActionResult, ActionError, runAction } from "@/server/action"
import { assertFreshSignIn, assertNotDemo, assertWritable, requireActionUser } from "@/server/authz"
import { db } from "@/server/db"
import {
  assistantMessage,
  joinAttempt,
  project,
  projectMember,
  task,
  user,
} from "@/server/db/schema"
import { requireProjectAction } from "@/server/project-access"
import { countActiveLeaders, getInvitePreview } from "./queries"
import {
  changeRoleInput,
  createProjectInput,
  inviteEnabledInput,
  joinInput,
  memberInput,
  projectIdInput,
  updateProjectInput,
} from "./schema"
import {
  breaksLastLeader,
  canActOnMember,
  CODE_NOT_FOUND,
  generateInviteCode,
  INVALID_INVITE,
  JOIN_WINDOW_MS,
  joinRateLimited,
  joinState,
  LAST_LEADER_ERROR,
  normalizeInviteCode,
  TEMPLATES,
  TOO_MANY_TRIES,
} from "./service"

function parse<T>(
  schema: {
    safeParse: (v: unknown) => {
      success: boolean
      data?: T
      error?: { issues: { message: string }[] }
    }
  },
  input: unknown,
): T {
  const r = schema.safeParse(input)
  if (!r.success) throw new ActionError(r.error?.issues[0]?.message ?? "Please check the form.")
  return r.data as T
}

function refresh(projectId?: string) {
  revalidatePath("/projects")
  if (projectId) revalidatePath(`/p/${projectId}`, "layout")
}

async function uniqueInviteCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateInviteCode()
    const [hit] = await db
      .select({ id: project.id })
      .from(project)
      .where(eq(project.inviteCode, code))
    if (!hit) return code
  }
  throw new Error("invite code space exhausted")
}

export async function createProject(input: {
  name: string
  description?: string
  school?: string
  section?: string
  template: string
}): Promise<ActionResult<{ id: string; inviteCode: string }>> {
  return runAction(async () => {
    const me = await requireActionUser()
    assertNotDemo(me, "project.create")
    assertWritable()
    const data = parse(createProjectInput, input)
    const inviteCode = await uniqueInviteCode()
    const starter = TEMPLATES[data.template].tasks
    const id = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(project)
        .values({
          name: data.name,
          description: data.description,
          school: data.school,
          section: data.section,
          template: data.template,
          inviteCode,
          nextTaskNumber: starter.length + 1,
          createdById: me.id,
        })
        .returning({ id: project.id })
      await tx.insert(projectMember).values({ projectId: p.id, userId: me.id, role: "leader" })
      if (starter.length) {
        await tx.insert(task).values(
          starter.map((title, i) => ({
            projectId: p.id,
            number: i + 1,
            title,
            createdById: me.id,
          })),
        )
      }
      await tx.update(user).set({ lastProjectId: p.id }).where(eq(user.id, me.id))
      return p.id
    })
    refresh()
    return { id, inviteCode }
  })
}

/** Join by invite code (from /join/<code> or the Join with code dialog). */
export async function joinProject(input: {
  code: string
}): Promise<ActionResult<{ projectId: string }>> {
  return runAction(async () => {
    const me = await requireActionUser()
    assertNotDemo(me, "project.join")
    assertWritable()
    const { code: raw } = parse(joinInput, input)
    const since = new Date(Date.now() - JOIN_WINDOW_MS)
    const [{ n }] = await db
      .select({ n: count() })
      .from(joinAttempt)
      .where(and(eq(joinAttempt.userId, me.id), gte(joinAttempt.createdAt, since)))
    if (joinRateLimited(n)) throw new ActionError(TOO_MANY_TRIES)

    const code = normalizeInviteCode(raw)
    const preview = code ? await getInvitePreview(code) : null
    const [existing] = preview
      ? await db
          .select({ id: projectMember.id })
          .from(projectMember)
          .where(
            and(
              eq(projectMember.projectId, preview.project.id),
              eq(projectMember.userId, me.id),
              isNull(projectMember.removedAt),
            ),
          )
      : []
    const state = joinState({
      found: Boolean(preview),
      inviteEnabled: preview?.project.inviteEnabled ?? false,
      archived: Boolean(preview?.project.archivedAt),
      alreadyMember: Boolean(existing),
    })
    await db.insert(joinAttempt).values({ userId: me.id, success: state.kind !== "invalid" })
    if (state.kind === "invalid" || !preview) {
      throw new ActionError(preview ? INVALID_INVITE : CODE_NOT_FOUND)
    }
    const projectId = preview.project.id
    if (state.kind === "can_join") {
      await db.transaction(async (tx) => {
        await tx.insert(projectMember).values({ projectId, userId: me.id, role: "member" })
        await tx.update(user).set({ lastProjectId: projectId }).where(eq(user.id, me.id))
        await recordActivity(
          { projectId, actorId: me.id, type: "member_joined", payload: { role: "member" } },
          tx,
        )
      })
    }
    refresh(projectId)
    return { projectId }
  })
}

export async function updateProject(input: {
  projectId: string
  name: string
  description?: string
  school?: string
  section?: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(updateProjectInput, input)
    await requireProjectAction(data.projectId, "project.edit")
    await db
      .update(project)
      .set({
        name: data.name,
        description: data.description,
        school: data.school,
        section: data.section,
      })
      .where(eq(project.id, data.projectId))
    refresh(data.projectId)
  })
}

export async function archiveProject(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = parse(projectIdInput, input)
    const ctx = await requireProjectAction(projectId, "project.archive")
    await assertFreshSignIn(ctx.user)
    await db.transaction(async (tx) => {
      await tx.update(project).set({ archivedAt: new Date() }).where(eq(project.id, projectId))
      await recordActivity({ projectId, actorId: ctx.user.id, type: "project_archived" }, tx)
    })
    refresh(projectId)
  })
}

export async function restoreProject(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = parse(projectIdInput, input)
    const ctx = await requireProjectAction(projectId, "project.archive", { allowArchived: true })
    await db.transaction(async (tx) => {
      await tx.update(project).set({ archivedAt: null }).where(eq(project.id, projectId))
      if (ctx.project.archivedAt) {
        await recordActivity({ projectId, actorId: ctx.user.id, type: "project_restored" }, tx)
      }
    })
    refresh(projectId)
  })
}

export async function setInviteEnabled(input: {
  projectId: string
  enabled: boolean
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(inviteEnabledInput, input)
    const ctx = await requireProjectAction(data.projectId, "member.invite")
    if (ctx.project.inviteEnabled === data.enabled) return
    await db.transaction(async (tx) => {
      await tx
        .update(project)
        .set({ inviteEnabled: data.enabled })
        .where(eq(project.id, data.projectId))
      await recordActivity(
        {
          projectId: data.projectId,
          actorId: ctx.user.id,
          type: data.enabled ? "invite_turned_on" : "invite_turned_off",
        },
        tx,
      )
    })
    refresh(data.projectId)
  })
}

export async function resetInviteCode(input: {
  projectId: string
}): Promise<ActionResult<{ inviteCode: string }>> {
  return runAction(async () => {
    const { projectId } = parse(projectIdInput, input)
    const ctx = await requireProjectAction(projectId, "member.invite")
    const inviteCode = await uniqueInviteCode()
    await db.transaction(async (tx) => {
      await tx.update(project).set({ inviteCode }).where(eq(project.id, projectId))
      await recordActivity({ projectId, actorId: ctx.user.id, type: "invite_reset" }, tx)
    })
    refresh(projectId)
    return { inviteCode }
  })
}

async function activeMembership(projectId: string, userId: string) {
  const [m] = await db
    .select()
    .from(projectMember)
    .where(
      and(
        eq(projectMember.projectId, projectId),
        eq(projectMember.userId, userId),
        isNull(projectMember.removedAt),
      ),
    )
  return m ?? null
}

export async function changeMemberRole(input: {
  projectId: string
  userId: string
  role: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(changeRoleInput, input)
    const ctx = await requireProjectAction(data.projectId, "member.changeRole")
    const target = await activeMembership(data.projectId, data.userId)
    if (!target) throw new ActionError("That person is no longer in this project.")
    if (
      !canActOnMember({
        actorRole: ctx.role,
        actorId: ctx.user.id,
        targetId: data.userId,
        kind: "changeRole",
      })
    ) {
      throw new ActionError("You don't have permission to do that.")
    }
    if (target.role === data.role) return
    const leaders = await countActiveLeaders(data.projectId)
    if (
      breaksLastLeader(leaders, { kind: "changeRole", targetRole: target.role, newRole: data.role })
    ) {
      throw new ActionError(LAST_LEADER_ERROR)
    }
    await assertFreshSignIn(ctx.user)
    await db.transaction(async (tx) => {
      await tx.update(projectMember).set({ role: data.role }).where(eq(projectMember.id, target.id))
      // Advisers can't hold tasks: unassign their open tasks (done work stays credited).
      if (data.role === "adviser") {
        await tx
          .update(task)
          .set({ assigneeId: null })
          .where(
            and(
              eq(task.projectId, data.projectId),
              eq(task.assigneeId, data.userId),
              ne(task.status, "done"),
            ),
          )
      }
      await recordActivity(
        {
          projectId: data.projectId,
          actorId: ctx.user.id,
          type: "role_changed",
          subjectUserId: data.userId,
          payload: { from: target.role, role: data.role },
        },
        tx,
      )
    })
    refresh(data.projectId)
  })
}

/** Remove a member: archive their membership, unassign their tasks (same transaction). */
export async function removeMember(input: {
  projectId: string
  userId: string
}): Promise<ActionResult> {
  return runAction(async () => {
    const data = parse(memberInput, input)
    const ctx = await requireProjectAction(data.projectId, "member.remove")
    if (
      !canActOnMember({
        actorRole: ctx.role,
        actorId: ctx.user.id,
        targetId: data.userId,
        kind: "remove",
      })
    ) {
      throw new ActionError(LAST_LEADER_ERROR)
    }
    const target = await activeMembership(data.projectId, data.userId)
    if (!target) return
    const leaders = await countActiveLeaders(data.projectId)
    if (breaksLastLeader(leaders, { kind: "remove", targetRole: target.role })) {
      throw new ActionError(LAST_LEADER_ERROR)
    }
    await db.transaction(async (tx) => {
      await tx
        .update(projectMember)
        .set({ removedAt: new Date() })
        .where(eq(projectMember.id, target.id))
      await tx
        .update(task)
        .set({ assigneeId: null })
        .where(
          and(
            eq(task.projectId, data.projectId),
            eq(task.assigneeId, data.userId),
            ne(task.status, "done"),
          ),
        )
      // Their Ask Dueable history in this project is deleted (owner decision 88).
      await tx
        .delete(assistantMessage)
        .where(
          and(
            eq(assistantMessage.projectId, data.projectId),
            eq(assistantMessage.userId, data.userId),
          ),
        )
      await recordActivity(
        {
          projectId: data.projectId,
          actorId: ctx.user.id,
          type: "member_removed",
          subjectUserId: data.userId,
        },
        tx,
      )
    })
    refresh(data.projectId)
  })
}

export async function leaveProject(input: { projectId: string }): Promise<ActionResult> {
  return runAction(async () => {
    const { projectId } = parse(projectIdInput, input)
    const ctx = await requireProjectAction(projectId, "project.leave", { allowArchived: true })
    const leaders = await countActiveLeaders(projectId)
    if (breaksLastLeader(leaders, { kind: "leave", targetRole: ctx.role })) {
      throw new ActionError(LAST_LEADER_ERROR)
    }
    await db.transaction(async (tx) => {
      await tx
        .update(projectMember)
        .set({ removedAt: new Date() })
        .where(
          and(
            eq(projectMember.projectId, projectId),
            eq(projectMember.userId, ctx.user.id),
            isNull(projectMember.removedAt),
          ),
        )
      await tx
        .update(task)
        .set({ assigneeId: null })
        .where(
          and(
            eq(task.projectId, projectId),
            eq(task.assigneeId, ctx.user.id),
            ne(task.status, "done"),
          ),
        )
      await tx
        .delete(assistantMessage)
        .where(
          and(eq(assistantMessage.projectId, projectId), eq(assistantMessage.userId, ctx.user.id)),
        )
      await recordActivity({ projectId, actorId: ctx.user.id, type: "member_left" }, tx)
    })
    refresh(projectId)
  })
}

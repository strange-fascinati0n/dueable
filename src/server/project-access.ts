import { and, eq, isNull } from "drizzle-orm"
import { notFound } from "next/navigation"
import { cache } from "react"
import { z } from "zod"
import { demoRefusal } from "@/features/demo/service"
import { isReadOnly, readOnlyRefusal } from "@/features/maintenance/service"
import { ARCHIVED_ERROR, NOT_A_MEMBER_ERROR } from "@/features/projects/service"
import { env } from "@/env"
import { ActionError } from "./action"
import { requireActionUser, requireUser, type SessionUser } from "./authz"
import { db } from "./db"
import { project, projectMember, type MemberRole } from "./db/schema"
import { type Action, can, WRITE_ACTIONS } from "./permissions"

export type ProjectRow = typeof project.$inferSelect
export type ProjectContext = { user: SessionUser; project: ProjectRow; role: MemberRole }

const uuid = z.uuid()

const loadMembership = cache(async (projectId: string, userId: string) => {
  if (!uuid.safeParse(projectId).success) return null
  const [row] = await db
    .select({ project, role: projectMember.role })
    .from(project)
    .innerJoin(
      projectMember,
      and(
        eq(projectMember.projectId, project.id),
        eq(projectMember.userId, userId),
        isNull(projectMember.removedAt),
      ),
    )
    .where(eq(project.id, projectId))
  return row ?? null
})

/** Pages: signed-in, consented, active member. Non-members get a 404. */
export async function requireProjectRole(projectId: string): Promise<ProjectContext> {
  const user = await requireUser()
  const row = await loadMembership(projectId, user.id)
  if (!row) notFound()
  return { user, project: row.project, role: row.role }
}

/** Pages: member with a permission; otherwise 404 (e.g. Settings for non-Leaders). */
export async function requirePermission(
  projectId: string,
  action: Action,
): Promise<ProjectContext> {
  const ctx = await requireProjectRole(projectId)
  if (!can(ctx.role, action)) notFound()
  return ctx
}

/**
 * Actions: member + permission. Write actions are refused on archived projects.
 * The shared demo account is refused a few actions ("That's turned off in the demo.").
 * A removed member gets "You're no longer a member of this project." and is sent to /projects.
 */
export async function requireProjectAction(
  projectId: string,
  action: Action,
  opts: { allowArchived?: boolean } = {},
): Promise<ProjectContext> {
  const user = await requireActionUser()
  const row = await loadMembership(projectId, user.id)
  if (!row) throw new ActionError(NOT_A_MEMBER_ERROR, "/projects")
  if (!can(row.role, action)) throw new ActionError("You don't have permission to do that.")
  // Shared demo: settings that touch other people (rename, archive, invites, remove, leave) are off.
  const demoOff = demoRefusal(user, action)
  if (demoOff) throw new ActionError(demoOff)
  // Read-only mode (maintenance, restore): every write and Ask Dueable are paused.
  const readOnly = readOnlyRefusal(isReadOnly(env), action)
  if (readOnly) throw new ActionError(readOnly)
  if (WRITE_ACTIONS.has(action) && row.project.archivedAt && !opts.allowArchived) {
    throw new ActionError(ARCHIVED_ERROR)
  }
  return { user, project: row.project, role: row.role }
}

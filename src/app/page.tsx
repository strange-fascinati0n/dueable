import { redirect } from "next/navigation"
import { isActiveMember } from "@/features/projects/queries"
import { rootDestination } from "@/features/projects/service"
import { db } from "@/server/db"
import { project } from "@/server/db/schema"
import { requireUser } from "@/server/authz"
import { eq } from "drizzle-orm"

// Signed out → /sign-in; signed in → last project if still a member and not archived, else /projects.
export default async function RootPage() {
  const me = await requireUser()
  let last: { id: string; isMember: boolean; archived: boolean } | null = null
  if (me.lastProjectId) {
    const [p] = await db
      .select({ archivedAt: project.archivedAt })
      .from(project)
      .where(eq(project.id, me.lastProjectId))
    if (p)
      last = {
        id: me.lastProjectId,
        isMember: await isActiveMember(me.lastProjectId, me.id),
        archived: Boolean(p.archivedAt),
      }
  }
  redirect(rootDestination(last))
}

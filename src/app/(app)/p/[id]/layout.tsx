import { eq } from "drizzle-orm"
import { ArchivedBanner, AppShell } from "@/components/shell/app-shell"
import { RestoreProjectButton } from "@/features/projects/components/restore-button"
import { db } from "@/server/db"
import { user } from "@/server/db/schema"
import { requireProjectRole } from "@/server/project-access"
import { getShellData } from "@/server/shell-data"

export default async function ProjectLayout({ children, params }: LayoutProps<"/p/[id]">) {
  const { id } = await params
  const ctx = await requireProjectRole(id)
  if (ctx.user.lastProjectId !== id) {
    await db.update(user).set({ lastProjectId: id }).where(eq(user.id, ctx.user.id))
  }
  const archived = Boolean(ctx.project.archivedAt)
  const data = await getShellData(ctx.user, {
    id,
    name: ctx.project.name,
    role: ctx.role,
    archived,
  })
  return (
    <AppShell
      data={data}
      banner={
        archived ? (
          <ArchivedBanner
            action={ctx.role === "leader" ? <RestoreProjectButton projectId={id} /> : null}
          />
        ) : null
      }
    >
      {children}
    </AppShell>
  )
}

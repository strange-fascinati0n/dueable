import { listSwitcherProjects } from "@/features/projects/queries"
import { hasOpenRound } from "@/features/peer-review/queries"
import type { ShellData, ShellProject } from "@/components/shell/shell-context"
import type { SessionUser } from "./authz"
import { canGlobal } from "./permissions"

export async function getShellData(
  user: SessionUser,
  project: Omit<ShellProject, "openRound"> | null = null,
): Promise<ShellData> {
  const [projects, openRound] = await Promise.all([
    listSwitcherProjects(user.id),
    project ? hasOpenRound(project.id) : Promise.resolve(false),
  ])
  return {
    user: {
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      isAdmin: canGlobal(user.role, "admin.users"),
    },
    projects,
    project: project ? { ...project, openRound } : null,
  }
}

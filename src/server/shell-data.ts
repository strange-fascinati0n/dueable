import { listSwitcherProjects } from "@/features/projects/queries"
import type { ShellData, ShellProject } from "@/components/shell/shell-context"
import type { SessionUser } from "./authz"
import { canGlobal } from "./permissions"

export async function getShellData(
  user: SessionUser,
  project: ShellProject | null = null,
): Promise<ShellData> {
  return {
    user: {
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      isAdmin: canGlobal(user.role, "admin.users"),
    },
    projects: await listSwitcherProjects(user.id),
    project,
  }
}

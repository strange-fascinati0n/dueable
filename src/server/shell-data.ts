import { avatarUrl, displayName } from "@/features/profile/service"
import { env } from "@/env"
import { assistantEnabled } from "@/features/assistant/service"
import { listSwitcherProjects } from "@/features/projects/queries"
import { hasOpenRound } from "@/features/peer-review/queries"
import { chatUnreadCount } from "@/features/chat/queries"
import { ensureDueReminders, unreadCount } from "@/features/notifications/queries"
import type { ShellData, ShellProject } from "@/components/shell/shell-context"
import type { SessionUser } from "./authz"
import { canGlobal } from "./permissions"

export async function getShellData(
  user: SessionUser,
  project: Omit<ShellProject, "openRound"> | null = null,
): Promise<ShellData> {
  const [projects, openRound, unread, chatUnread] = await Promise.all([
    listSwitcherProjects(user.id),
    project ? hasOpenRound(project.id) : Promise.resolve(false),
    // Lazy due reminders (once per Manila day), then the bell's unread count.
    ensureDueReminders(user.id).then(() => unreadCount(user.id)),
    project ? chatUnreadCount(user.id, project.id) : Promise.resolve(0),
  ])
  return {
    user: {
      name: displayName(user),
      email: user.email,
      image: avatarUrl(user),
      isAdmin: canGlobal(user.role, "admin.users") && !user.isDemo,
      isDemo: Boolean(user.isDemo),
    },
    projects,
    project: project ? { ...project, openRound } : null,
    unread,
    assistant: assistantEnabled(env),
    chatUnread,
  }
}

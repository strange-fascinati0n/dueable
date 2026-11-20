import { AppShell } from "@/components/shell/app-shell"
import { requireUser } from "@/server/authz"
import { getShellData } from "@/server/shell-data"

export default async function Layout({ children }: { children: React.ReactNode }) {
  const me = await requireUser()
  return <AppShell data={await getShellData(me)}>{children}</AppShell>
}

import type { Metadata } from "next"
import { UserTable } from "@/features/admin/components/user-table"
import { listUsers } from "@/features/admin/queries"
import { requireAdmin } from "@/server/authz"

export const metadata: Metadata = { title: "Users" }

export default async function AdminUsersPage() {
  const me = await requireAdmin()
  const users = await listUsers()
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-display">Users</h1>
      <UserTable users={users} meId={me.id} />
    </div>
  )
}

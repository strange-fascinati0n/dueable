import type { Metadata } from "next"
import { SettingsForm } from "@/features/projects/components/settings-form"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Settings" }

export default async function SettingsPage({ params }: PageProps<"/p/[id]/settings">) {
  const { id } = await params
  const ctx = await requirePermission(id, "project.edit")
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-display">Settings</h1>
      <SettingsForm
        projectId={id}
        name={ctx.project.name}
        description={ctx.project.description}
        archived={Boolean(ctx.project.archivedAt)}
      />
    </div>
  )
}

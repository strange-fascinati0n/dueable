import type { Metadata } from "next"
import { AreaHeader } from "@/components/shell/area-header"
import { env } from "@/env"
import { SettingsForm } from "@/features/projects/components/settings-form"
import { storageLine } from "@/features/projects/service"
import { storedBytes, storedBytesByProject } from "@/features/submissions/queries"
import { STORAGE_CAP_BYTES } from "@/lib/upload-rules"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Settings" }

export default async function SettingsPage({ params }: PageProps<"/p/[id]/settings">) {
  const { id } = await params
  const ctx = await requirePermission(id, "project.edit")
  const [mine, app] = await Promise.all([storedBytesByProject([id]), storedBytes()])
  return (
    <div className="flex flex-col gap-6">
      <AreaHeader projectId={id} area="team" role={ctx.role} active="settings" />
      <div className="max-w-2xl">
        <SettingsForm
          projectId={id}
          name={ctx.project.name}
          description={ctx.project.description}
          school={ctx.project.school}
          section={ctx.project.section}
          storageLine={storageLine(mine.get(id) ?? 0, app, STORAGE_CAP_BYTES)}
          archived={Boolean(ctx.project.archivedAt)}
          devLogin={env.DEV_PASSWORD_LOGIN}
        />
      </div>
    </div>
  )
}

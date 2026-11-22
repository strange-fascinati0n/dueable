import type { Metadata } from "next"
import { NewProjectWizard } from "@/features/projects/components/new-project-wizard"
import { redirect } from "next/navigation"
import { appUrl } from "@/server/app-url"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "New project" }

export default async function NewProjectPage() {
  const me = await requireUser()
  // The shared demo account stays inside the demo project.
  if (me.isDemo) redirect("/")
  return (
    <div className="mx-auto w-full max-w-2xl">
      <NewProjectWizard origin={appUrl()} />
    </div>
  )
}

import type { Metadata } from "next"
import { NewProjectWizard } from "@/features/projects/components/new-project-wizard"
import { appUrl } from "@/server/app-url"

export const metadata: Metadata = { title: "New project" }

export default function NewProjectPage() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <NewProjectWizard origin={appUrl()} />
    </div>
  )
}

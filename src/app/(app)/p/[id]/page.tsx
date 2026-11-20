import { requireProjectRole } from "@/server/project-access"

// Project Home (built in Feature 4).
export default async function ProjectHome({ params }: PageProps<"/p/[id]">) {
  const { id } = await params
  const ctx = await requireProjectRole(id)
  return <h1 className="text-display">{ctx.project.name}</h1>
}

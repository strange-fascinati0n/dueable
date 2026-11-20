import type { Metadata } from "next"
import { StatusPill } from "@/components/status-pill"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Your projects" }

// Placeholder until the Projects feature ships (Phase 6).
export default async function ProjectsPage() {
  const me = await requireUser()
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-display">Your projects</h1>
      <p className="flex flex-wrap items-center gap-2">
        Signed in as <span className="font-semibold">{me.name}</span>
        <StatusPill tone={me.role === "admin" ? "accent" : "neutral"}>
          {me.role === "admin" ? "Admin" : "User"}
        </StatusPill>
      </p>
    </div>
  )
}

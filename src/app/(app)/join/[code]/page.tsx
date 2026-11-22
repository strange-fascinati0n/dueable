import { Users } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { JoinButton } from "@/features/projects/components/join-card"
import { getInvitePreview, isActiveMember } from "@/features/projects/queries"
import { INVALID_INVITE, joinState, normalizeInviteCode } from "@/features/projects/service"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Join project" }

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const me = await requireUser()
  // The shared demo account can't join real projects.
  if (me.isDemo) redirect("/")
  const { code: raw } = await params
  const code = normalizeInviteCode(decodeURIComponent(raw))
  const preview = code ? await getInvitePreview(code) : null
  const alreadyMember = preview ? await isActiveMember(preview.project.id, me.id) : false
  const state = joinState({
    found: Boolean(preview),
    inviteEnabled: preview?.project.inviteEnabled ?? false,
    archived: Boolean(preview?.project.archivedAt),
    alreadyMember,
  })
  if (state.kind === "already_member" && preview) redirect(`/p/${preview.project.id}`)

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 pt-6">
      <Card className="flex flex-col gap-4 p-6 shadow-card">
        {state.kind === "can_join" && preview && code ? (
          <>
            <h1 className="text-title break-words">{preview.project.name}</h1>
            <div className="flex flex-col gap-1 text-sm text-muted-foreground">
              {preview.leaderName ? (
                <span className="truncate" title={preview.leaderName}>
                  Led by {preview.leaderName}
                </span>
              ) : null}
              <span className="flex items-center gap-1">
                <Users className="size-4" strokeWidth={1.5} aria-hidden />
                {preview.memberCount} {preview.memberCount === 1 ? "member" : "members"}
              </span>
            </div>
            <JoinButton code={code} />
          </>
        ) : (
          <>
            <p className="text-lead">{INVALID_INVITE}</p>
            <Button asChild variant="outline" className="self-start">
              <Link href="/projects">Go to your projects</Link>
            </Button>
          </>
        )}
      </Card>
    </div>
  )
}

import type { Metadata } from "next"
import { AreaHeader } from "@/components/shell/area-header"
import { Card } from "@/components/ui/card"
import { env } from "@/env"
import { DEMO_INVITES_OFF } from "@/features/demo/service"
import { InviteCard } from "@/features/projects/components/invite-card"
import { MemberList } from "@/features/projects/components/member-list"
import { listMembers } from "@/features/projects/queries"
import { appUrl } from "@/server/app-url"
import { can } from "@/server/permissions"
import { requirePermission } from "@/server/project-access"

export const metadata: Metadata = { title: "Members" }

export default async function MembersPage({ params }: PageProps<"/p/[id]/members">) {
  const { id } = await params
  const ctx = await requirePermission(id, "member.view")
  const demo = ctx.project.isDemo
  const members = await listMembers(id, ctx.role, { hideEmails: demo })
  const readOnly = Boolean(ctx.project.archivedAt)

  return (
    <div className="flex flex-col gap-6">
      <AreaHeader projectId={id} area="team" role={ctx.role} active="members" />
      {can(ctx.role, "member.invite") && demo ? (
        <Card className="flex flex-col gap-2 p-4 shadow-card">
          <h2 className="text-lead font-semibold">Invite people</h2>
          <p className="text-sm text-muted-foreground">{DEMO_INVITES_OFF}</p>
        </Card>
      ) : can(ctx.role, "member.invite") ? (
        <InviteCard
          projectId={id}
          projectName={ctx.project.name}
          inviteCode={ctx.project.inviteCode}
          enabled={ctx.project.inviteEnabled}
          origin={appUrl()}
          readOnly={readOnly}
        />
      ) : null}
      <MemberList
        projectId={id}
        projectName={ctx.project.name}
        members={members}
        viewerId={ctx.user.id}
        viewerRole={ctx.role}
        readOnly={readOnly}
        demo={demo}
        devLogin={env.DEV_PASSWORD_LOGIN}
      />
    </div>
  )
}

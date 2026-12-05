"use client"

import { Clock, LogOut, MoreHorizontal, UserMinus } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { RolePill } from "@/components/role-pill"
import { StatusPill } from "@/components/status-pill"
import { UserAvatar } from "@/components/user-avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAction } from "@/components/use-action"
import {
  ConfirmItsYouDialog,
  reconfirmReturnPath,
  useReconfirmReturn,
} from "@/features/account/components/confirm-its-you"
import { reconfirmText } from "@/features/account/service"
import { DEMO_HELPER } from "@/features/demo/service"
import { formatDate } from "@/lib/format"
import type { MemberRole } from "@/server/db/schema"
import { changeMemberRole, leaveProject, removeMember } from "../actions"
import type { MemberRow } from "../queries"
import { INACTIVE_LABEL, inactiveLine, ROLE_LABEL, showInactive } from "../service"

type Props = {
  projectId: string
  projectName: string
  members: MemberRow[]
  viewerId: string
  viewerRole: MemberRole
  readOnly: boolean
  /** Shared demo: remove/leave are shown but turned off. */
  demo?: boolean
  devLogin?: boolean
}

/** Leaders see "Inactive 60+ days" + last active date (+ open tasks) under other people's names. */
function InactiveNote({ m, projectId, show }: { m: MemberRow; projectId: string; show: boolean }) {
  if (!show || !m.inactiveSince) return null
  const line = inactiveLine({
    lastActiveDay: m.inactiveSince,
    role: m.role,
    openTasks: m.openTasks,
  })
  return (
    <span className="flex flex-col items-start gap-1 pt-1">
      <StatusPill tone="warning" icon={Clock}>
        {INACTIVE_LABEL}
      </StatusPill>
      <span className="text-xs text-muted-foreground">
        {line.text}
        {line.showTasksLink ? (
          <>
            {" · "}
            <Link
              href={`/p/${projectId}/tasks?assignee=${m.userId}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              See tasks
            </Link>
          </>
        ) : null}
      </span>
    </span>
  )
}

type Pending = { kind: "remove"; m: MemberRow } | { kind: "leave" } | null

function RowMenu({
  m,
  isSelf,
  viewerRole,
  readOnly,
  demo,
  onRole,
  onAsk,
}: {
  m: MemberRow
  isSelf: boolean
  viewerRole: MemberRole
  readOnly: boolean
  demo?: boolean
  onRole: (role: MemberRole) => void
  onAsk: (p: Pending) => void
}) {
  if (readOnly) return null
  const leader = viewerRole === "leader"
  if (!leader && !isSelf) return null
  const roles = (["leader", "member", "adviser"] as const).filter((r) => r !== m.role)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for ${m.name}`}>
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {leader
          ? roles.map((r) => (
              <DropdownMenuItem key={r} onSelect={() => onRole(r)}>
                Make {ROLE_LABEL[r]}
              </DropdownMenuItem>
            ))
          : null}
        {leader && !isSelf ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={demo}
              onSelect={() => onAsk({ kind: "remove", m })}
            >
              <UserMinus className="size-4" aria-hidden /> Remove from project
            </DropdownMenuItem>
            {demo ? <DemoOffNote /> : null}
          </>
        ) : null}
        {isSelf ? (
          <>
            {leader ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              variant="destructive"
              disabled={demo}
              onSelect={() => onAsk({ kind: "leave" })}
            >
              <LogOut className="size-4" aria-hidden /> Leave project
            </DropdownMenuItem>
            {demo ? <DemoOffNote /> : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function DemoOffNote() {
  return <p className="px-2 pb-1 text-xs text-muted-foreground">{DEMO_HELPER}</p>
}

export function MemberList({
  projectId,
  projectName,
  members,
  viewerId,
  viewerRole,
  readOnly,
  demo,
  devLogin = false,
}: Props) {
  const { run } = useAction()
  const router = useRouter()
  const pathname = usePathname()
  const [ask, setAsk] = useState<Pending>(null)
  /** A role change waiting on Confirm it's you (before) or one more click (after). */
  const [roleAsk, setRoleAsk] = useState<{
    m: MemberRow
    role: MemberRole
    stage: "reconfirm" | "confirm"
  } | null>(null)
  const showEmail = viewerRole !== "member"

  const setRole = (m: MemberRow, role: MemberRole) =>
    run(() => changeMemberRole({ projectId, userId: m.userId, role }), {
      success: `${m.name} is now ${ROLE_LABEL[role]}`,
      onReconfirm: () => setRoleAsk({ m, role, stage: "reconfirm" }),
    })

  useReconfirmReturn("role", (params) => {
    const m = members.find((x) => x.userId === params.get("user"))
    const role = params.get("role")
    if (m && (role === "leader" || role === "member" || role === "adviser") && role !== m.role) {
      setRoleAsk({ m, role, stage: "confirm" })
    }
  })

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border bg-card shadow-card md:block">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-[36%] px-4 py-2 font-medium">Name</th>
              {showEmail ? <th className="w-[26%] px-4 py-2 font-medium">Email</th> : null}
              <th className="w-[13%] px-4 py-2 font-medium">Role</th>
              <th className="px-4 py-2 font-medium">Joined</th>
              <th className="w-[10%] px-4 py-2 text-right font-medium">Open tasks</th>
              <th className="w-14 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.userId} className="border-b last:border-0">
                <td className="px-4 py-2">
                  <span className="flex min-w-0 items-center gap-3">
                    <UserAvatar name={m.name} image={m.image} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium" title={m.name}>
                        {m.name}
                        {m.userId === viewerId ? (
                          <span className="font-normal text-muted-foreground"> (you)</span>
                        ) : null}
                      </span>
                      {m.fullName ? (
                        <span className="truncate text-xs text-muted-foreground" title={m.fullName}>
                          {m.fullName}
                        </span>
                      ) : null}
                      <InactiveNote
                        m={m}
                        projectId={projectId}
                        show={showInactive(viewerRole, m.userId === viewerId)}
                      />
                    </span>
                  </span>
                </td>
                {showEmail ? (
                  <td className="truncate px-4 py-2 text-muted-foreground" title={m.email ?? ""}>
                    {m.email}
                  </td>
                ) : null}
                <td className="px-4 py-2">
                  <RolePill role={m.role} />
                </td>
                <td className="px-4 py-2 text-muted-foreground">Joined {formatDate(m.joinedAt)}</td>
                <td className="tabular px-4 py-2 text-right">{m.openTasks}</td>
                <td className="px-2 py-2 text-right">
                  <RowMenu
                    m={m}
                    isSelf={m.userId === viewerId}
                    viewerRole={viewerRole}
                    readOnly={readOnly}
                    demo={demo}
                    onRole={(r) => setRole(m, r)}
                    onAsk={setAsk}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone stacked rows */}
      <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-card md:hidden">
        {members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 p-3">
            <UserAvatar name={m.name} image={m.image} className="size-9" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-medium" title={m.name}>
                {m.name}
                {m.userId === viewerId ? (
                  <span className="font-normal text-muted-foreground"> (you)</span>
                ) : null}
              </span>
              {m.fullName ? (
                <span className="truncate text-xs text-muted-foreground" title={m.fullName}>
                  {m.fullName}
                </span>
              ) : null}
              {showEmail && m.email ? (
                <span className="truncate text-xs text-muted-foreground" title={m.email}>
                  {m.email}
                </span>
              ) : null}
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <RolePill role={m.role} />
                <span>Joined {formatDate(m.joinedAt)}</span>
                <span className="tabular">· {m.openTasks} open</span>
              </span>
              <InactiveNote
                m={m}
                projectId={projectId}
                show={showInactive(viewerRole, m.userId === viewerId)}
              />
            </div>
            <RowMenu
              m={m}
              isSelf={m.userId === viewerId}
              viewerRole={viewerRole}
              readOnly={readOnly}
              demo={demo}
              onRole={(r) => setRole(m, r)}
              onAsk={setAsk}
            />
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={ask?.kind === "remove"}
        onOpenChange={(o) => !o && setAsk(null)}
        title={ask?.kind === "remove" ? `Remove ${ask.m.name} from ${projectName}?` : ""}
        description="Their tasks become unassigned. Their submissions stay."
        confirmLabel="Remove"
        destructive
        onConfirm={() => {
          if (ask?.kind === "remove") {
            const m = ask.m
            void run(() => removeMember({ projectId, userId: m.userId }), {
              success: `${m.name} was removed`,
            })
          }
        }}
      />
      <ConfirmItsYouDialog
        open={roleAsk?.stage === "reconfirm"}
        onOpenChange={(o) => !o && setRoleAsk(null)}
        text={reconfirmText("role", roleAsk?.m.name)}
        returnTo={
          roleAsk
            ? reconfirmReturnPath(pathname, "role", { user: roleAsk.m.userId, role: roleAsk.role })
            : pathname
        }
        devLogin={devLogin}
      />
      <ConfirmDialog
        open={roleAsk?.stage === "confirm"}
        onOpenChange={(o) => !o && setRoleAsk(null)}
        title={roleAsk ? `Make ${roleAsk.m.name} ${ROLE_LABEL[roleAsk.role]}?` : ""}
        confirmLabel="Change role"
        onConfirm={() => {
          if (roleAsk) void setRole(roleAsk.m, roleAsk.role)
          setRoleAsk(null)
        }}
      />
      <ConfirmDialog
        open={ask?.kind === "leave"}
        onOpenChange={(o) => !o && setAsk(null)}
        title={`Leave ${projectName}?`}
        description="You'll need a new invite to come back."
        confirmLabel="Leave"
        destructive
        onConfirm={() =>
          void run(() => leaveProject({ projectId }), {
            refresh: false,
            onSuccess: () => router.push("/projects"),
          })
        }
      />
    </>
  )
}

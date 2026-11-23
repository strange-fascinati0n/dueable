"use client"

import { CircleCheck, CircleOff } from "lucide-react"
import { useState } from "react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { useAction } from "@/components/use-action"
import { formatDate } from "@/lib/format"
import { setAccountEnabled } from "../actions"

type Row = {
  id: string
  name: string
  nickname: string | null
  email: string
  createdAt: Date
  banned: boolean | null
  projects: number
}

function Status({ banned }: { banned: boolean | null }) {
  return banned ? (
    <StatusPill tone="danger" icon={CircleOff}>
      Turned off
    </StatusPill>
  ) : (
    <StatusPill tone="success" icon={CircleCheck}>
      Active
    </StatusPill>
  )
}

export function UserTable({ users, meId }: { users: Row[]; meId: string }) {
  const { run, pending } = useAction()
  const [target, setTarget] = useState<Row | null>(null)

  const action = (u: Row) =>
    u.id === meId ? null : u.banned ? (
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          run(() => setAccountEnabled({ userId: u.id, on: true }), { success: "Account turned on" })
        }
      >
        Turn on account
      </Button>
    ) : (
      <Button size="sm" variant="outline" disabled={pending} onClick={() => setTarget(u)}>
        Turn off account
      </Button>
    )

  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border bg-card shadow-card md:block">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-[24%] px-4 py-2 font-medium">Name</th>
              <th className="w-[28%] px-4 py-2 font-medium">Email</th>
              <th className="px-4 py-2 font-medium">Joined</th>
              <th className="px-4 py-2 text-right font-medium">Projects</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="w-40 px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="max-w-0 px-4 py-2">
                  <span className="block truncate font-medium" title={u.name}>
                    {u.name}
                  </span>
                  {u.nickname ? (
                    <span
                      className="block truncate text-xs text-muted-foreground"
                      title={u.nickname}
                    >
                      Nickname: {u.nickname}
                    </span>
                  ) : null}
                </td>
                <td className="truncate px-4 py-2 text-muted-foreground" title={u.email}>
                  {u.email}
                </td>
                <td className="px-4 py-2 text-muted-foreground">{formatDate(u.createdAt)}</td>
                <td className="tabular px-4 py-2 text-right">{u.projects}</td>
                <td className="px-4 py-2">
                  <Status banned={u.banned} />
                </td>
                <td className="px-4 py-2 text-right">{action(u)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-card md:hidden">
        {users.map((u) => (
          <li key={u.id} className="flex flex-col gap-2 p-3">
            <span className="truncate font-medium" title={u.name}>
              {u.name}
            </span>
            {u.nickname ? (
              <span className="truncate text-xs text-muted-foreground" title={u.nickname}>
                Nickname: {u.nickname}
              </span>
            ) : null}
            <span className="truncate text-xs text-muted-foreground" title={u.email}>
              {u.email}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Status banned={u.banned} />
              <span>Joined {formatDate(u.createdAt)}</span>
              <span className="tabular">· {u.projects} projects</span>
            </span>
            <div>{action(u)}</div>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={Boolean(target)}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target ? `Turn off ${target.name}'s account?` : ""}
        description="They'll be signed out and can't sign in."
        confirmLabel="Turn off"
        destructive
        onConfirm={() => {
          if (target)
            void run(() => setAccountEnabled({ userId: target.id, on: false }), {
              success: "Account turned off",
            })
        }}
      />
    </>
  )
}

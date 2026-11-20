"use client"

import { useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { devSignInAs } from "../actions"

const USERS = [
  { key: "ADMIN", label: "Carlo · Leader, admin" },
  { key: "STAFF", label: "Ana · Member" },
  { key: "MEMBER2", label: "Ben · Member (long name)" },
  { key: "ADVISER", label: "Prof. Cruz · Adviser" },
  { key: "NEW", label: "Nina · new, not consented" },
]

export function DevQuickSignIn() {
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">Seeded test users</p>
      <div className="grid grid-cols-1 gap-2">
        {USERS.map((u) => (
          <Button
            key={u.key}
            variant="outline"
            size="sm"
            disabled={pending}
            className="justify-start"
            onClick={() =>
              start(async () => {
                const res = await devSignInAs(u.key)
                if (res && !res.ok) toast.error(res.error)
              })
            }
          >
            {u.label}
          </Button>
        ))}
      </div>
    </div>
  )
}

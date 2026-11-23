import { Archive, TriangleAlert, Users } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/user-avatar"
import { DeleteAccountButton } from "@/features/account/components/delete-account"
import { getSoleLeaderBlocks } from "@/features/account/queries"
import { DEMO_HELPER } from "@/features/demo/service"
import { GoogleCalendarSection } from "@/features/google-calendar/components/google-calendar-section"
import { isConnected, leadsActiveProject } from "@/features/google-calendar/queries"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Account" }

export default async function AccountPage() {
  const me = await requireUser()
  const [blocks, connected, leads] = await Promise.all([
    me.isDemo ? [] : getSoleLeaderBlocks(me.id),
    me.isDemo ? false : isConnected(me.id),
    leadsActiveProject(me.id),
  ])
  const googleState = me.isDemo ? "demo" : connected ? "connected" : "notConnected"

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-display">Account</h1>

      <Card className="flex flex-col gap-4 p-4 shadow-card">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar name={me.name} image={me.image} className="size-12" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-semibold" title={me.name}>
              {me.name}
            </span>
            <span
              className="truncate text-sm text-muted-foreground"
              title={me.isDemo ? "" : me.email}
            >
              {me.isDemo ? "Shared demo account" : me.email}
            </span>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {me.isDemo
            ? "The demo account can't be changed."
            : "Managed by your Google account. Change your name or photo there; it updates here the next time you sign in."}
        </p>
      </Card>

      {leads || connected ? (
        <Suspense>
          <GoogleCalendarSection state={googleState} email={me.email} />
        </Suspense>
      ) : null}

      <Card className="flex flex-col gap-3 p-4 shadow-card">
        <h2 className="text-lead font-semibold">Delete my account</h2>
        {me.isDemo ? (
          <>
            <p className="text-sm text-muted-foreground">
              Erases your name, email, photo and Google sign-in. Group work stays as “Deleted user”.
            </p>
            <Button variant="destructive" className="self-start" disabled title={DEMO_HELPER}>
              Delete my account
            </Button>
            <p className="text-xs text-muted-foreground">{DEMO_HELPER}</p>
          </>
        ) : blocks.length ? (
          <div className="flex flex-col gap-3">
            <p className="flex items-start gap-2 text-sm">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              Make someone else Leader or archive these projects first:
            </p>
            <ul className="flex flex-col divide-y rounded-md border">
              {blocks.map((b) => (
                <li
                  key={b.projectId}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="min-w-0 flex-1 truncate font-medium" title={b.projectName}>
                    {b.projectName}
                  </span>
                  {b.fix === "members" ? (
                    <Link
                      href={`/p/${b.projectId}/members`}
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
                    >
                      <Users className="size-4" aria-hidden /> Members
                    </Link>
                  ) : (
                    <Link
                      href={`/p/${b.projectId}/settings`}
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
                    >
                      <Archive className="size-4" aria-hidden /> Settings → Archive
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Erases your name, email, photo and Google sign-in. Your tasks, comments and
              submissions stay in your groups as “Deleted user”. You can sign in with Google again
              later as a new account.
            </p>
            <DeleteAccountButton />
          </>
        )}
      </Card>
    </div>
  )
}

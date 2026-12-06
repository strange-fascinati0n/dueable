import { Archive, ChevronRight, EyeOff, ShieldCheck, TriangleAlert, Users } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DeleteAccountButton } from "@/features/account/components/delete-account"
import { SignedInDevices } from "@/features/account/components/signed-in-devices"
import { getSoleLeaderBlocks, listMySessions } from "@/features/account/queries"
import {
  DEMO_DEVICES_TEXT,
  DEVICES_FOOTER,
  deviceSubline,
  parseDevice,
} from "@/features/account/service"
import { env } from "@/env"
import { formatDate } from "@/lib/format"
import { ProfileForm } from "@/features/profile/components/profile-form"
import { avatarUrl, displayName, profileView } from "@/features/profile/service"
import { DEMO_HELPER } from "@/features/demo/service"
import { GoogleCalendarSection } from "@/features/google-calendar/components/google-calendar-section"
import { isConnected, leadsActiveProject } from "@/features/google-calendar/queries"
import { getPrefs } from "@/features/privacy/queries"
import { PRIVACY_TEXT } from "@/features/privacy/service"
import { currentSession, requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Account" }

export default async function AccountPage() {
  const me = await requireUser()
  const current = await currentSession()
  const [blocks, connected, leads, sessions, prefs] = await Promise.all([
    me.isDemo ? [] : getSoleLeaderBlocks(me.id),
    me.isDemo ? false : isConnected(me.id),
    leadsActiveProject(me.id),
    me.isDemo || !current ? [] : listMySessions(me.id, current.id),
    getPrefs(me.id),
  ])
  const devices = sessions.map((s) => {
    const d = parseDevice(s.userAgent)
    return {
      id: s.id,
      label: d.label,
      kind: d.kind,
      current: s.current,
      subline: deviceSubline(s, formatDate),
    }
  })
  const googleState = me.isDemo ? "demo" : connected ? "connected" : "notConnected"

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h1 className="text-display">Account</h1>

      <Card className="flex flex-col gap-4 p-4 shadow-card">
        <h2 className="text-lead font-semibold">Profile</h2>
        <ProfileForm
          googleName={me.name}
          nickname={me.nickname ?? null}
          displayName={displayName(me)}
          avatar={avatarUrl(me)}
          email={me.email}
          isDemo={Boolean(me.isDemo)}
          view={profileView(me)}
        />
        {prefs.hidePhoto ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <EyeOff className="size-3.5" aria-hidden /> {PRIVACY_TEXT.hiddenFromOthers}
          </p>
        ) : null}
      </Card>

      {leads || connected ? (
        <Suspense>
          <GoogleCalendarSection state={googleState} email={me.email} />
        </Suspense>
      ) : null}

      <Card id="signed-in" className="flex scroll-mt-20 flex-col gap-3 p-4 shadow-card">
        <h2 className="text-lead font-semibold">Where you&apos;re signed in</h2>
        {me.isDemo ? (
          <p className="text-sm text-muted-foreground">{DEMO_DEVICES_TEXT}</p>
        ) : (
          <>
            <SignedInDevices rows={devices} />
            <p className="text-xs text-muted-foreground">{DEVICES_FOOTER}</p>
          </>
        )}
      </Card>

      <Card className="p-0 shadow-card">
        <Link
          href="/account/privacy"
          className="flex min-h-11 items-center gap-3 rounded-[inherit] p-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-lead font-semibold">{PRIVACY_TEXT.title}</span>
            <span className="text-sm text-muted-foreground">{PRIVACY_TEXT.cardLine}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </Card>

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
            <DeleteAccountButton devLogin={env.DEV_PASSWORD_LOGIN} />
          </>
        )}
      </Card>
    </div>
  )
}

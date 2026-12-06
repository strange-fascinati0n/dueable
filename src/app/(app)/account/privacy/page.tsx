import { ChevronLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { DownloadMyData } from "@/features/privacy/components/download-my-data"
import { PrivacySettings } from "@/features/privacy/components/privacy-settings"
import { getPrefs } from "@/features/privacy/queries"
import { PRIVACY_TEXT, WHO_SEES_WHAT } from "@/features/privacy/service"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Privacy and your data" }

const linkClass =
  "inline-flex min-h-11 items-center text-sm text-primary underline-offset-4 hover:underline"

export default async function PrivacySettingsPage() {
  const me = await requireUser()
  const prefs = await getPrefs(me.id)
  const demo = Boolean(me.isDemo)

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href="/account" className={`${linkClass} -ml-1 gap-1 self-start`}>
          <ChevronLeft className="size-4" aria-hidden /> Account
        </Link>
        <h1 className="text-display">{PRIVACY_TEXT.title}</h1>
      </div>

      <Card className="flex flex-col gap-3 p-4 shadow-card">
        <h2 className="text-lead font-semibold">{PRIVACY_TEXT.whoSees}</h2>
        <dl className="flex flex-col divide-y">
          {WHO_SEES_WHAT.map((r) => (
            <div key={r.item} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
              <dt className="font-medium sm:w-48 sm:shrink-0">{r.item}</dt>
              <dd className="text-sm text-muted-foreground">{r.text}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="flex flex-col gap-1 p-4 shadow-card">
        <h2 className="text-lead font-semibold">{PRIVACY_TEXT.settings}</h2>
        <PrivacySettings initial={prefs} demo={demo} />
      </Card>

      <Card className="flex flex-col gap-3 p-4 shadow-card">
        <h2 className="text-lead font-semibold">{PRIVACY_TEXT.download}</h2>
        <DownloadMyData demo={demo} />
      </Card>

      <div className="flex flex-wrap gap-x-6">
        <Link href="/privacy" className={linkClass}>
          Privacy Notice
        </Link>
        <Link href="/security" className={linkClass}>
          How we protect your data
        </Link>
      </div>
    </div>
  )
}

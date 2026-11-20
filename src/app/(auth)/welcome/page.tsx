import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Logo } from "@/components/logo"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { ConsentForm } from "@/features/auth/components/consent-form"
import { requireUser } from "@/server/authz"

export const metadata: Metadata = { title: "Before you start" }

export default async function WelcomePage() {
  const me = await requireUser({ allowUnconsented: true })
  if (me.consentedAt) redirect("/")

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md shadow-card">
        <CardHeader className="gap-4">
          <Logo />
          <h1 className="text-title">Before you start</h1>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm">
            <li>
              Dueable stores your Google name, email and photo, plus what you add to projects.
            </li>
            <li>
              Your group sees your name and photo. Only Leaders and Advisers see your email and your
              submitted files.
            </li>
            <li>Your data is stored in Singapore with Vercel, Neon and Cloudflare.</li>
            <li>To ask for deletion, email the contact in the Privacy Notice.</li>
          </ul>
          <Link href="/privacy" className="text-sm text-primary underline-offset-4 hover:underline">
            Read the full Privacy Notice
          </Link>
          <ConsentForm />
        </CardContent>
      </Card>
    </main>
  )
}

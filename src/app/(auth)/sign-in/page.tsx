import type { Metadata } from "next"
import Link from "next/link"
import { Logo } from "@/components/logo"
import { DevQuickSignIn } from "@/features/auth/components/dev-quick-sign-in"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { env } from "@/env"
import {
  BANNED,
  DemoSignInButton,
  DevSignInForm,
  GoogleSignInButton,
  NoticeToast,
  SIGN_IN_FAILED,
} from "@/features/auth/components/sign-in-buttons"
import { noticeText } from "@/features/demo/service"

export const metadata: Metadata = { title: "Sign in" }

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const sp = await searchParams
  const next = typeof sp.next === "string" ? sp.next : undefined
  const errorParam = typeof sp.error === "string" ? sp.error : undefined
  const error = errorParam ? (/ban/i.test(errorParam) ? BANNED : SIGN_IN_FAILED) : null
  const notice = noticeText(sp.notice)

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <Card className="w-full max-w-sm shadow-card">
        <CardHeader className="flex flex-col items-center gap-3 text-center">
          <Logo className="text-title" />
          <p className="text-muted-foreground">Group projects, done together.</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="rounded-md bg-danger/12 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <GoogleSignInButton next={next} />
          {env.DEMO_ENABLED ? (
            <>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                or
                <span className="h-px flex-1 bg-border" />
              </div>
              <DemoSignInButton />
            </>
          ) : null}
          <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
            >
              Privacy Notice
            </Link>
            <Link
              href="/security"
              className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
            >
              Security
            </Link>
          </div>
        </CardContent>
      </Card>

      {notice ? <NoticeToast message={notice} /> : null}
      {env.DEV_PASSWORD_LOGIN ? (
        <Card className="w-full max-w-sm border-dashed shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Dev sign-in</CardTitle>
            <p className="text-xs text-muted-foreground">
              Local development only. Use a seeded test user.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              {process.env.SEED_ADMIN_EMAIL ? <DevQuickSignIn /> : null}
              <DevSignInForm next={next} />
            </div>
          </CardContent>
        </Card>
      ) : null}
    </main>
  )
}

"use client"

import { Loader2, PlayCircle } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

export const SIGN_IN_FAILED = "Sign-in didn't finish. Please try again."
export const BANNED = "This account has been turned off. Contact the Dueable team."

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/"
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
      />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
      />
    </svg>
  )
}

export function GoogleSignInButton({ next }: { next?: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inMessenger, setInMessenger] = useState(false)

  useEffect(() => {
    // Facebook Messenger's in-app browser may block Google sign-in.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (UA is client-only)
    setInMessenger(/FBAN|FBAV|FB_IAB|Messenger/i.test(navigator.userAgent))
  }, [])

  async function onClick() {
    setPending(true)
    setError(null)
    const { error } = await authClient.signIn.social({
      provider: "google",
      callbackURL: safeNext(next),
      errorCallbackURL: "/sign-in?error=google",
    })
    if (error) {
      setError(SIGN_IN_FAILED)
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" variant="outline" className="w-full" onClick={onClick} disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <GoogleMark />}
        Continue with Google
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {inMessenger ? (
        <p className="text-xs text-muted-foreground">
          Having trouble? Open this page in Safari or Chrome.
        </p>
      ) : null}
    </div>
  )
}

/** Shared demo: Better Auth's demo endpoint starts a 2-hour session as "Demo Leader". */
export function DemoSignInButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onClick() {
    setPending(true)
    setError(null)
    const { error } = await authClient.$fetch("/demo/sign-in", { method: "POST" })
    if (error) {
      setError(
        error.status === 429
          ? "Too many tries. Please wait a minute."
          : (error.message ?? SIGN_IN_FAILED),
      )
      setPending(false)
      return
    }
    router.replace("/")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" variant="secondary" className="w-full" onClick={onClick} disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <PlayCircle className="size-4" aria-hidden />
        )}
        Try the demo
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Shared demo, no sign-in. Resets daily.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** One toast for a notice after a forced sign-out (deleted account, demo closed/ended). */
export function NoticeToast({ message }: { message: string }) {
  const shown = useRef(false)
  useEffect(() => {
    if (shown.current) return
    shown.current = true
    toast(message)
  }, [message])
  return null
}

export function DevSignInForm({ next }: { next?: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setPending(true)
    setError(null)
    const { error } = await authClient.signIn.email({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      callbackURL: safeNext(next),
    })
    if (error) {
      setError(/ban/i.test(`${error.code ?? ""} ${error.message ?? ""}`) ? BANNED : SIGN_IN_FAILED)
      setPending(false)
      return
    }
    router.replace(safeNext(next))
    router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dev-email">Email</Label>
        <Input id="dev-email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dev-password">Password</Label>
        <Input
          id="dev-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Sign in
      </Button>
    </form>
  )
}

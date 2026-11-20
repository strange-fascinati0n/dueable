"use client"

import { Button } from "@/components/ui/button"

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-title">Something went wrong.</h1>
      <p className="text-muted-foreground">
        Please try again. If it keeps happening, reload the page.
      </p>
      <Button onClick={reset}>Try again</Button>
    </main>
  )
}

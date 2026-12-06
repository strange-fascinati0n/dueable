"use client"

import { DatabaseZap } from "lucide-react"
import { useDbDown } from "@/components/use-db-down"
import { Button } from "@/components/ui/button"
import { DB_DOWN_BODY, DB_DOWN_TITLE } from "@/features/maintenance/service"

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const dbDown = useDbDown()
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-4 text-center">
      {dbDown ? (
        <>
          <DatabaseZap className="size-8 text-muted-foreground" aria-hidden />
          <h1 className="text-title text-balance">{DB_DOWN_TITLE}</h1>
          <p className="text-muted-foreground">{DB_DOWN_BODY}</p>
        </>
      ) : (
        <>
          <h1 className="text-title">Something went wrong.</h1>
          <p className="text-muted-foreground">
            Please try again. If it keeps happening, reload the page.
          </p>
        </>
      )}
      <Button onClick={reset}>Try again</Button>
    </main>
  )
}

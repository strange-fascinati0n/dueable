"use client"

import { useDbDown } from "@/components/use-db-down"
import { DB_DOWN_BODY, DB_DOWN_TITLE } from "@/features/maintenance/service"

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const dbDown = useDbDown()
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100dvh",
          margin: 0,
          padding: 16,
          colorScheme: "light dark",
        }}
      >
        <div style={{ textAlign: "center", maxWidth: 480 }}>
          <h1>{dbDown ? DB_DOWN_TITLE : "Something went wrong."}</h1>
          {dbDown ? <p>{DB_DOWN_BODY}</p> : null}
          <button onClick={reset} style={{ minHeight: 44, padding: "10px 16px", marginTop: 12 }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  )
}

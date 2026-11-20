"use client"

import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { joinProject } from "../actions"

export function JoinButton({ code }: { code: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await joinProject({ code })
            if (!res.ok) setError(res.error)
            else router.push(`/p/${res.data.projectId}`)
          })
        }
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        Join as Member
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

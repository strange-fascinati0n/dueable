"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { ensureRiskBrief } from "../actions"

/**
 * First Leader/Adviser visit of the day: ask the server for today's brief once, then refresh the
 * page to show the AI sentences. The code-only list is already on screen meanwhile.
 */
export function BriefLoader({ projectId }: { projectId: string }) {
  const router = useRouter()
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    ensureRiskBrief({ projectId }).then((res) => {
      if (res.ok && res.data.changed) router.refresh()
    })
  }, [projectId, router])
  return null
}

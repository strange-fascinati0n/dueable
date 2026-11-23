"use client"

import { Hand, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { checkIn } from "../actions"
import { checkedInToast } from "../service"

/** "I'm here" — the server decides Present/Late from its own clock. */
export function CheckInButton({
  projectId,
  meetingId,
  className,
  size = "default",
}: {
  projectId: string
  meetingId: string
  className?: string
  size?: "default" | "sm" | "lg"
}) {
  const { run, pending } = useAction()
  return (
    <Button
      size={size}
      className={cn("min-h-11", className)}
      disabled={pending}
      onClick={() =>
        run(() => checkIn({ projectId, meetingId }), {
          onSuccess: (d) => toast.success(checkedInToast(d.status, new Date(d.at))),
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Hand aria-hidden />}
      I&apos;m here
    </Button>
  )
}

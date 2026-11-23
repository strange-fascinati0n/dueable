"use client"

import { CalendarDays, Loader2, RefreshCw } from "lucide-react"
import Link from "next/link"
import { useAction } from "@/components/use-action"
import { Button } from "@/components/ui/button"
import { retryMeetLink } from "../actions"
import { MEET_LINK_READY, NO_MEET_LINK } from "../service"

/** Owner only: "Open in Google Calendar", or "No Meet link yet." + Create Meet link. */
export function GoogleMeetingActions({
  projectId,
  meetingId,
  eventLink,
  needsLink,
  connected,
}: {
  projectId: string
  meetingId: string
  eventLink: string | null
  needsLink: boolean
  connected: boolean
}) {
  const { run, pending } = useAction()
  return (
    <>
      {needsLink ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{NO_MEET_LINK}</span>
          {connected ? (
            <Button
              variant="outline"
              className="min-h-11"
              disabled={pending}
              onClick={() =>
                run(() => retryMeetLink({ projectId, meetingId }), { success: MEET_LINK_READY })
              }
            >
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <RefreshCw aria-hidden />
              )}
              Create Meet link
            </Button>
          ) : (
            <Link
              href="/account#google"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Connect Google Calendar
            </Link>
          )}
        </div>
      ) : null}
      {eventLink ? (
        <Button asChild variant="ghost" className="min-h-11 w-full sm:w-auto">
          <a href={eventLink} target="_blank" rel="noopener noreferrer">
            <CalendarDays aria-hidden /> Open in Google Calendar
          </a>
        </Button>
      ) : null}
    </>
  )
}

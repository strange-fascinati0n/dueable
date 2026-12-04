"use client"

import { Loader2, TriangleAlert } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useId, useState } from "react"
import { toast } from "sonner"
import { useAction } from "@/components/use-action"
import { type GoogleFormOption, OWNER_DISCONNECTED_NOTE } from "@/features/google-calendar/service"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { createMeeting, updateMeeting } from "../actions"
import { MEETING_OFFICIAL } from "../proposals"
import {
  AGENDA_TOO_LONG,
  checkMeetingLink,
  googleOtherLeaderNote,
  MAX_AGENDA,
  MAX_LOCATION,
  MAX_TITLE,
  meetingTimes,
  TITLE_REQUIRED,
} from "../service"

export type GoogleOption = GoogleFormOption

export type MeetingFormInitial = {
  title: string
  day: string
  start: string
  end: string
  location: string
  meetingUrl: string
  agenda: string
}

export const GOOGLE_FAILED_TOAST =
  "Meeting saved, but Google didn't create a Meet link. Try again from the meeting page."

type Field = "title" | "date" | "start" | "end" | "link" | "agenda"

export function MeetingForm({
  projectId,
  meetingId,
  initial,
  google,
  cancelHref,
  proposal,
}: {
  projectId: string
  meetingId?: string
  initial: MeetingFormInitial
  google: GoogleOption
  cancelHref: string
  /** Make official: the proposal and option picked, and who marked that time Busy. */
  proposal?: { id: string; optionId: string; busyWarning: string | null }
}) {
  const id = useId()
  const router = useRouter()
  const { run, pending } = useAction()
  const [v, setV] = useState(initial)
  const [useGoogle, setUseGoogle] = useState(true)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})

  // Native "Leave site?" prompt while there are unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  function set<K extends keyof MeetingFormInitial>(k: K, value: string) {
    setV((s) => ({ ...s, [k]: value }))
    setDirty(true)
  }

  const linkPasted = v.meetingUrl.trim().length > 0

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const next: Partial<Record<Field, string>> = {}
    if (!v.title.trim()) next.title = TITLE_REQUIRED
    const times = meetingTimes(v.day, v.start, v.end)
    if (!times.ok) next[times.field] = times.error
    const link = checkMeetingLink(v.meetingUrl)
    if (!link.ok) next.link = link.error
    if (v.agenda.length > MAX_AGENDA) next.agenda = AGENDA_TOO_LONG
    setErrors(next)
    if (Object.keys(next).length) return
    const payload = {
      projectId,
      title: v.title,
      day: v.day,
      start: v.start,
      end: v.end,
      location: v.location,
      meetingUrl: v.meetingUrl,
      agenda: v.agenda,
    }
    run<{ id: string; googleFailed?: boolean }>(
      () =>
        meetingId
          ? updateMeeting({ ...payload, meetingId })
          : createMeeting({
              ...payload,
              createGoogleMeet: google.kind === "checkbox" && useGoogle && !linkPasted,
              ...(proposal ? { proposalId: proposal.id, optionId: proposal.optionId } : {}),
            }),
      {
        refresh: false,
        onSuccess: (d) => {
          setDirty(false)
          if (d.googleFailed) toast.warning(GOOGLE_FAILED_TOAST, { duration: 8000 })
          else toast.success(meetingId ? "Changes saved" : MEETING_OFFICIAL)
          router.push(`/p/${projectId}/meetings/${d.id}`)
          router.refresh()
        },
      },
    )
  }

  const err = (f: Field) =>
    errors[f] ? (
      <p id={`${id}-${f}-err`} className="text-sm text-danger" role="alert">
        {errors[f]}
      </p>
    ) : null
  const describedBy = (f: Field) => (errors[f] ? `${id}-${f}-err` : undefined)

  return (
    <form onSubmit={submit} className="flex max-w-2xl min-w-0 flex-col gap-6" noValidate>
      <h1 className="text-display">
        {meetingId ? "Edit meeting" : proposal ? "Make official" : "Set official meeting"}
      </h1>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={v.title}
          maxLength={MAX_TITLE}
          placeholder="e.g. Chapter 3 planning"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={describedBy("title")}
          onChange={(e) => set("title", e.target.value)}
        />
        {err("title")}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">When (Philippine time)</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
          <div className="col-span-2 flex flex-col gap-2 sm:col-span-1">
            <Label htmlFor={`${id}-date`} className="text-xs text-muted-foreground">
              Date
            </Label>
            <Input
              id={`${id}-date`}
              type="date"
              value={v.day}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={describedBy("date")}
              onChange={(e) => set("day", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-start`} className="text-xs text-muted-foreground">
              Start time
            </Label>
            <Input
              id={`${id}-start`}
              type="time"
              value={v.start}
              aria-invalid={Boolean(errors.start)}
              aria-describedby={describedBy("start")}
              onChange={(e) => set("start", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-end`} className="text-xs text-muted-foreground">
              End time
            </Label>
            <Input
              id={`${id}-end`}
              type="time"
              value={v.end}
              aria-invalid={Boolean(errors.end)}
              aria-describedby={describedBy("end")}
              onChange={(e) => set("end", e.target.value)}
            />
          </div>
        </div>
        {err("date")}
        {err("start")}
        {err("end")}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-location`}>
          Location <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={`${id}-location`}
          value={v.location}
          maxLength={MAX_LOCATION}
          placeholder="e.g. Room 304, Barangay Hall"
          onChange={(e) => set("location", e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-link`}>
          Online link <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id={`${id}-link`}
          type="url"
          inputMode="url"
          value={v.meetingUrl}
          placeholder="https://"
          aria-invalid={Boolean(errors.link)}
          aria-describedby={describedBy("link")}
          onChange={(e) => set("meetingUrl", e.target.value)}
        />
        {err("link")}
        <GoogleLine
          google={google}
          linkPasted={linkPasted}
          checked={useGoogle}
          onChecked={setUseGoogle}
          id={id}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-agenda`}>
          Agenda <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id={`${id}-agenda`}
          value={v.agenda}
          maxLength={MAX_AGENDA}
          rows={6}
          aria-invalid={Boolean(errors.agenda)}
          aria-describedby={describedBy("agenda")}
          onChange={(e) => set("agenda", e.target.value)}
        />
        <span className="tabular self-end text-xs text-muted-foreground">
          {v.agenda.length.toLocaleString("en-US")}/4,000
        </span>
        {err("agenda")}
      </div>

      {proposal?.busyWarning ? (
        <p className="flex items-start gap-2 text-sm text-warning" role="note">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span className="break-words">{proposal.busyWarning}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {meetingId ? "Save changes" : proposal ? "Make official" : "Set official"}
        </Button>
        <Button asChild variant="outline">
          <Link href={cancelHref}>Cancel</Link>
        </Button>
      </div>
    </form>
  )
}

function GoogleLine({
  google,
  linkPasted,
  checked,
  onChecked,
  id,
}: {
  google: GoogleOption
  linkPasted: boolean
  checked: boolean
  onChecked: (v: boolean) => void
  id: string
}) {
  switch (google.kind) {
    case "connect":
      return (
        <p className="text-sm text-muted-foreground">
          Want automatic Meet links?{" "}
          <Link
            href="/account#google"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Connect Google Calendar
          </Link>
        </p>
      )
    case "checkbox":
      return linkPasted ? (
        <p className="text-sm text-muted-foreground">Use my pasted link instead</p>
      ) : (
        <label
          htmlFor={`${id}-google`}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm"
        >
          <input
            id={`${id}-google`}
            type="checkbox"
            checked={checked}
            onChange={(e) => onChecked(e.target.checked)}
            className="size-4 shrink-0 accent-primary"
          />
          Create a Google Meet link and add this to my Google Calendar
        </label>
      )
    case "owner":
      return (
        <p className="text-sm text-muted-foreground">
          Changes here also update the event on your Google Calendar.
        </p>
      )
    case "ownerDisconnected":
      return <p className="text-sm text-muted-foreground">{OWNER_DISCONNECTED_NOTE}</p>
    case "other":
      return (
        <p className="text-sm text-muted-foreground">{googleOtherLeaderNote(google.ownerName)}</p>
      )
    default:
      return null
  }
}

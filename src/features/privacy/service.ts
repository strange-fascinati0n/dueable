// Pure rules for Account › Privacy: bell groups, the mute rule, setting input, page text.
import { z } from "zod"
import type { NotificationKind } from "@/server/db/schema/notifications"

/** Bell groups a person can mute. Sign-in alerts (`new_sign_in`) belong to none: never muted. */
export const BELL_GROUPS = {
  deadlines: ["task_due_soon", "task_overdue", "deliverable_due_soon", "deliverable_overdue"],
  assignments: ["task_assigned", "deliverable_assigned"],
  reviews: ["submission_received", "submission_approved", "submission_needs_revision"],
  meetings: [
    "meeting_scheduled",
    "meeting_changed",
    "meeting_cancelled",
    "meeting_today",
    "meeting_proposed",
    "meeting_proposal_changed",
    "meeting_cant_attend",
  ],
  chat_mentions: ["chat_mention"],
  early_warnings: ["risk_high"],
} as const satisfies Record<string, readonly NotificationKind[]>

export type BellGroup = keyof typeof BELL_GROUPS
export const BELL_GROUP_KEYS = Object.keys(BELL_GROUPS) as BellGroup[]

export const BELL_GROUP_LABELS: Record<BellGroup, string> = {
  deadlines: "Deadlines",
  assignments: "Assignments",
  reviews: "Reviews",
  meetings: "Meetings",
  chat_mentions: "Chat mentions",
  early_warnings: "Early warnings",
}

/** Which group a kind belongs to, or null (sign-in alerts and any kind no group lists). */
export function bellGroupOf(kind: NotificationKind): BellGroup | null {
  for (const g of BELL_GROUP_KEYS) {
    if ((BELL_GROUPS[g] as readonly NotificationKind[]).includes(kind)) return g
  }
  return null
}

/** Is this bell kind muted by these saved group keys? Sign-in alerts never are. */
export function isMuted(kind: NotificationKind, muted: readonly string[] | null | undefined) {
  if (kind === "new_sign_in" || !muted?.length) return false
  const group = bellGroupOf(kind)
  return group !== null && muted.includes(group)
}

/** Keep only the saved values that are real group keys (old or unknown ones are dropped). */
export function cleanMuted(muted: readonly string[] | null | undefined): BellGroup[] {
  return BELL_GROUP_KEYS.filter((g) => muted?.includes(g))
}

export type Prefs = { hidePhoto: boolean; aiOptOut: boolean; mutedKinds: BellGroup[] }
export const DEFAULT_PREFS: Prefs = { hidePhoto: false, aiOptOut: false, mutedKinds: [] }

/** One switch changed on the Privacy page. */
export const settingInput = z.discriminatedUnion("setting", [
  z.object({ setting: z.literal("hidePhoto"), on: z.boolean() }),
  z.object({ setting: z.literal("aiOptOut"), on: z.boolean() }),
  z.object({
    setting: z.literal("bell"),
    group: z.enum(BELL_GROUP_KEYS as [BellGroup, ...BellGroup[]]),
    on: z.boolean(),
  }),
])
export type SettingInput = z.infer<typeof settingInput>

/** New prefs after one switch: bell `on` means the bell is shown (not muted). */
export function applySetting(prefs: Prefs, input: SettingInput): Prefs {
  if (input.setting === "hidePhoto") return { ...prefs, hidePhoto: input.on }
  if (input.setting === "aiOptOut") return { ...prefs, aiOptOut: input.on }
  const muted = new Set(prefs.mutedKinds)
  if (input.on) muted.delete(input.group)
  else muted.add(input.group)
  return { ...prefs, mutedKinds: cleanMuted([...muted]) }
}

/** Toast after a switch is saved. */
export function settingToast(input: SettingInput): string {
  if (input.setting === "hidePhoto")
    return input.on ? "Your photo is hidden from others." : "Your photo is shown again."
  if (input.setting === "aiOptOut")
    return input.on
      ? "Your tasks are kept out of the AI."
      : "Your tasks can be used by the AI again."
  const label = BELL_GROUP_LABELS[input.group]
  return input.on ? `${label} notifications turned on.` : `${label} notifications turned off.`
}

/** "Who sees what" rows; each matches a rule in code (see the comment beside it). */
export const WHO_SEES_WHAT: readonly { item: string; text: string }[] = [
  { item: "Name and nickname", text: "Everyone in projects you share." },
  // permissions.ts canSeeEmails: Leaders and Advisers.
  { item: "Email", text: "Only Leaders and Advisers of projects you share." },
  // profile/service.ts canSeeAvatar (shares an active project) + hide photo.
  { item: "Photo", text: "People in projects you share (unless you hide it below)." },
  { item: "Tasks", text: "Everyone in that project." },
  // submissions/service.ts canSeeSubmission: submitter, Leaders, Advisers.
  { item: "Uploaded files and reviews", text: "You and that project's Leaders and Advisers." },
  { item: "Group chat", text: "Everyone in that project." },
  // assistant/service.ts HISTORY_DAYS.
  { item: "Ask Dueable history", text: "Only you. Kept 90 days." },
  // projects/queries.ts inactiveDay + INACTIVE_DAYS.
  { item: "Last active", text: "Leaders see it only after 60 days without use." },
  { item: "Devices", text: "Only you (Account › Where you're signed in)." },
]

export const PRIVACY_TEXT = {
  title: "Privacy and your data",
  cardLine: "Who sees what, your settings, download your data",
  whoSees: "Who sees what",
  settings: "Your settings",
  hidePhoto: "Hide my photo",
  hidePhotoHelp: "Others see your initials.",
  hiddenFromOthers: "Hidden from others",
  aiOptOut: "Keep my tasks out of the AI",
  aiOptOutHelp: "Your tasks and name aren't sent to the AI. Basic warnings still show your tasks.",
  keptOut: "Your tasks are kept out of the AI.",
  bells: "Bell notifications",
  signInNote: "Sign-in alerts can't be turned off.",
  download: "Download my data",
  downloadHelp:
    "One ZIP file with what you made or were given: your profile, projects, tasks, comments, submissions and their reviews, meetings, chat messages you sent, ratings you gave, Ask Dueable history and your own uploaded files.",
} as const

/** Bell rows minus those their recipient muted (sign-in alerts always stay). */
export function dropMuted<T extends { userId: string; kind: NotificationKind }>(
  rows: readonly T[],
  muted: ReadonlyMap<string, readonly string[]>,
): T[] {
  if (!muted.size) return [...rows]
  return rows.filter((r) => !isMuted(r.kind, muted.get(r.userId)))
}

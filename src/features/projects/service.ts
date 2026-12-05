// Pure rules for projects & members. No database or network here.
import { daysBetween, formatDate, manilaDay } from "@/lib/format"
import type { MemberRole, ProjectTemplate } from "@/server/db/schema"

export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const INVITE_LENGTH = 8

/** 8 chars from the unambiguous alphabet. `random` returns [0,1) (injectable for tests). */
export function generateInviteCode(random: () => number = Math.random): string {
  let code = ""
  for (let i = 0; i < INVITE_LENGTH; i++) {
    code += INVITE_ALPHABET[Math.floor(random() * INVITE_ALPHABET.length)]
  }
  return code
}

/** User input → stored form: uppercase, no dash/spaces. Returns null if it can't be a code. */
export function normalizeInviteCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "")
  if (code.length !== INVITE_LENGTH) return null
  for (const ch of code) if (!INVITE_ALPHABET.includes(ch)) return null
  return code
}

/** "K7P4QX2M" → "K7P4-QX2M". */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export const LAST_LEADER_ERROR =
  "A project needs at least one Leader. Make someone else Leader first."
export const NOT_A_MEMBER_ERROR = "You're no longer a member of this project."
export const ARCHIVED_ERROR = "This project is archived."
export const INVALID_INVITE =
  "This invite link isn't valid anymore. Ask your project leader for a new one."
export const CODE_NOT_FOUND = "We couldn't find a project with that code."
export const TOO_MANY_TRIES = "Too many tries. Please wait a few minutes."

export type MemberChange =
  | { kind: "leave"; targetRole: MemberRole }
  | { kind: "remove"; targetRole: MemberRole }
  | { kind: "changeRole"; targetRole: MemberRole; newRole: MemberRole }

/** Would this change leave the project with zero Leaders? */
export function breaksLastLeader(activeLeaderCount: number, change: MemberChange): boolean {
  if (change.targetRole !== "leader") return false
  if (change.kind === "changeRole" && change.newRole === "leader") return false
  return activeLeaderCount <= 1
}

/** Leader-only member actions: a Leader can't remove themselves (they "leave" instead). */
export function canActOnMember(input: {
  actorRole: MemberRole
  actorId: string
  targetId: string
  kind: "remove" | "changeRole"
}): boolean {
  if (input.actorRole !== "leader") return false
  if (input.kind === "remove" && input.actorId === input.targetId) return false
  return true
}

export const JOIN_LIMIT = 10
export const JOIN_WINDOW_MS = 10 * 60 * 1000

export function joinRateLimited(attemptsInWindow: number): boolean {
  return attemptsInWindow >= JOIN_LIMIT
}

/** Progress % = done ÷ all active tasks; null when there are no tasks. */
export function progressPercent(done: number, total: number): number | null {
  if (total <= 0) return null
  return Math.round((done / total) * 100)
}

export type JoinState = { kind: "invalid" } | { kind: "already_member" } | { kind: "can_join" }

export function joinState(input: {
  found: boolean
  inviteEnabled: boolean
  archived: boolean
  alreadyMember: boolean
}): JoinState {
  if (!input.found) return { kind: "invalid" }
  if (input.alreadyMember) return { kind: "already_member" }
  if (!input.inviteEnabled || input.archived) return { kind: "invalid" }
  return { kind: "can_join" }
}

export const ROLE_LABEL: Record<MemberRole, string> = {
  leader: "Leader",
  member: "Member",
  adviser: "Adviser",
}

export const TEMPLATES: Record<
  ProjectTemplate,
  { label: string; description: string; tasks: string[] }
> = {
  thesis: {
    label: "Thesis",
    description: "Chapters, data gathering and defense prep.",
    tasks: [
      "Choose research topic",
      "Write Chapter 1 – Introduction",
      "Write Chapter 2 – Review of Related Literature",
      "Write Chapter 3 – Methodology",
      "Gather and analyze data",
      "Write Chapter 4 – Results and Discussion",
      "Write Chapter 5 – Conclusion and Recommendations",
      "Prepare defense slides",
    ],
  },
  org_event: {
    label: "Org event",
    description: "Plan, promote and report on an event.",
    tasks: [
      "Set event goals and budget",
      "Book the venue",
      "Invite speakers",
      "Prepare program flow",
      "Promote on social media",
      "Prepare certificates and materials",
      "Write post-event report",
    ],
  },
  grant: {
    label: "Grant",
    description: "Prepare and submit a funding proposal.",
    tasks: [
      "Review funder requirements",
      "Draft project summary",
      "Prepare budget",
      "Gather supporting documents",
      "Write narrative report",
      "Submit proposal",
    ],
  },
  blank: { label: "Blank", description: "Start from scratch.", tasks: [] },
}

export function starterTaskLabel(template: ProjectTemplate): string {
  const n = TEMPLATES[template].tasks.length
  return n === 0 ? "No starter tasks" : `${n} starter tasks`
}

/** Where "/" sends a signed-in user. */
export function rootDestination(
  lastProject: { isMember: boolean; archived: boolean; id: string } | null,
) {
  return lastProject && lastProject.isMember && !lastProject.archived
    ? `/p/${lastProject.id}`
    : "/projects"
}

// --- Inactive members (Leaders only) ------------------------------------------------------------

export const INACTIVE_DAYS = 60
export const INACTIVE_LABEL = "Inactive 60+ days"

/**
 * Inactive = no signed-in page view or action for 60+ Manila calendar days. Unknown (null) never
 * counts as inactive.
 */
export function inactiveInfo(
  lastSeenAt: Date | null | undefined,
  now: Date,
): { inactive: false } | { inactive: true; lastActiveDay: string } {
  if (!lastSeenAt) return { inactive: false }
  const lastActiveDay = manilaDay(lastSeenAt)
  if (daysBetween(lastActiveDay, manilaDay(now)) < INACTIVE_DAYS) return { inactive: false }
  return { inactive: true, lastActiveDay }
}

/** Second line under an inactive member's name: date, then open tasks (Members/Leaders only). */
export function inactiveLine(input: {
  lastActiveDay: string
  role: MemberRole
  openTasks: number
}): { text: string; showTasksLink: boolean } {
  const date = `Last active ${formatDate(input.lastActiveDay)}`
  if (input.role === "adviser") return { text: date, showTasksLink: false }
  if (input.openTasks === 0) return { text: `${date} · No open tasks`, showTasksLink: false }
  const tasks = `${input.openTasks} open ${input.openTasks === 1 ? "task" : "tasks"}`
  return { text: `${date} · ${tasks}`, showTasksLink: true }
}

/** Shown to Leaders only, never on the viewer's own row. */
export function showInactive(viewerRole: MemberRole, isSelf: boolean): boolean {
  return viewerRole === "leader" && !isSelf
}

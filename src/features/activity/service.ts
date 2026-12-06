// Pure rules for Team › Activity log (Leaders only). No database here.
import type { ActivityType, MemberRole } from "@/server/db/schema"

/** Types the Activity log lists. */
export const LOG_TYPES = [
  "role_changed",
  "member_removed",
  "member_left",
  "member_joined",
  "project_archived",
  "project_restored",
  "invite_reset",
  "invite_turned_on",
  "invite_turned_off",
  "project_exported",
] as const satisfies readonly ActivityType[]

/** Types only the Activity log shows (Home's Recent activity skips them). */
export const LOG_ONLY_TYPES: ReadonlySet<ActivityType> = new Set<ActivityType>([
  "project_archived",
  "project_restored",
  "invite_reset",
  "invite_turned_on",
  "invite_turned_off",
  "project_exported",
])

export const LOG_PAGE_SIZE = 50
export const LOG_EMPTY =
  "No changes yet. Role changes, removals, archiving, invite link changes and exports show up here."

const ROLE_WORD: Record<MemberRole, string> = {
  leader: "Leader",
  member: "Member",
  adviser: "Adviser",
}

function roleWord(v: unknown): string | null {
  return typeof v === "string" && v in ROLE_WORD ? ROLE_WORD[v as MemberRole] : null
}

export type LogEntry = {
  type: ActivityType
  actorName: string
  subjectName: string | null
  payload: Record<string, string | number | null>
}

/** One sentence per entry. Old rows without from/role use the shorter wording. */
export function activityLogSentence(e: LogEntry): string {
  const actor = e.actorName
  const subject = e.subjectName ?? "someone"
  switch (e.type) {
    case "role_changed": {
      const to = roleWord(e.payload.role)
      const from = roleWord(e.payload.from)
      if (to && from) return `${actor} changed ${subject} from ${from} to ${to}`
      if (to) return `${actor} changed ${subject}'s role to ${to}`
      return `${actor} changed ${subject}'s role`
    }
    case "member_removed":
      return `${actor} removed ${subject}`
    case "member_left":
      return `${actor} left the project`
    case "member_joined": {
      const role = roleWord(e.payload.role)
      return role ? `${actor} joined as ${role}` : `${actor} joined the project`
    }
    case "project_archived":
      return `${actor} archived the project`
    case "project_restored":
      return `${actor} restored the project`
    case "invite_reset":
      return `${actor} made a new invite link (the old one stopped working)`
    case "invite_turned_on":
      return `${actor} turned the invite link on`
    case "invite_turned_off":
      return `${actor} turned the invite link off`
    case "project_exported":
      return e.payload.choice === "data_and_files"
        ? `${actor} exported the project (data and files)`
        : `${actor} exported the project (data only)`
    default:
      return `${actor} made a change`
  }
}

/** The short text label next to each entry's icon (status never by colour alone). */
export function logTypeLabel(type: ActivityType): string {
  switch (type) {
    case "role_changed":
      return "Role"
    case "member_removed":
      return "Removed"
    case "member_left":
      return "Left"
    case "member_joined":
      return "Joined"
    case "project_archived":
      return "Archived"
    case "project_restored":
      return "Restored"
    case "project_exported":
      return "Export"
    default:
      return "Invite link"
  }
}

export type LogItem = {
  id: string
  type: ActivityType
  label: string
  sentence: string
  actorName: string
  actorImage: string | null
  createdAt: Date
}

/** A log row as the screen shows it. */
export function toLogItem(
  r: LogEntry & { id: string; actorImage: string | null; createdAt: Date },
): LogItem {
  return {
    id: r.id,
    type: r.type,
    label: logTypeLabel(r.type),
    sentence: activityLogSentence(r),
    actorName: r.actorName,
    actorImage: r.actorImage,
    createdAt: r.createdAt,
  }
}

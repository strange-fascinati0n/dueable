// Pure rules for the app-wide profile (nickname + photo). No database or network here.
import { z } from "zod"
import { DELETED_NAME } from "@/features/account/service"
import type { AvatarSource, MemberRole } from "@/server/db/schema"

export const NICKNAME_MAX = 40
export const NICKNAME_TOO_LONG = "Keep your nickname under 40 characters."
export const NICKNAME_INVALID = "Remove the hidden characters from your nickname."
export const PHOTO_TYPE_ERROR = "Choose a JPG, PNG or WebP image."
export const PHOTO_TOO_BIG = "That image is over 5 MB."
export const PHOTO_UPLOAD_ERROR = "Couldn't upload the photo. Try again."
export const PROFILE_HELPER =
  "Shown to people in your projects. Leaders and advisers also see your full name."
/** Photos people pick (before the browser re-encodes them to 256×256). */
export const PHOTO_PICK_MAX_BYTES = 5 * 1024 * 1024
export const PHOTO_PICK_TYPES = ["image/jpeg", "image/png", "image/webp"] as const
export const PHOTO_SIZE_PX = 256

/** Characters as people see them: one emoji (even a family or flag) counts as one. */
export function visibleLength(text: string): number {
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].length
}

/** First visible character (a whole emoji, never half of one). */
function firstChar(word: string): string {
  const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word)
  return seg[Symbol.iterator]().next().value?.segment ?? ""
}

/** Avatar initials: first + last word's first character ("Benz" → "B", "Ana Reyes" → "AR"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  const first = firstChar(parts[0])
  const last = parts.length > 1 ? firstChar(parts[parts.length - 1]) : ""
  return (first + last).toUpperCase()
}

/** Nickname input: trimmed, inner whitespace collapsed; empty → null (show the Google name). */
export const nicknameInput = z.object({
  nickname: z
    .string()
    .max(400, NICKNAME_TOO_LONG)
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .refine((s) => !/\p{Cc}/u.test(s), NICKNAME_INVALID)
    .refine((s) => visibleLength(s) <= NICKNAME_MAX, NICKNAME_TOO_LONG)
    .transform((s) => (s ? s : null)),
})

type Named = { name: string; nickname?: string | null }

const same = (a: string, b: string) =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: "accent" }) === 0

/**
 * The name to show. Nickname if set, else the Google name. `full` (Leaders/Advisers on grading
 * screens) adds the Google name: "Benz (Benedicto Villanueva)", once when they're the same.
 * Deleted accounts are always "Deleted user".
 */
export function displayName(p: Named, opts: { full?: boolean } = {}): string {
  if (p.name === DELETED_NAME) return DELETED_NAME
  const nick = p.nickname?.trim()
  if (!nick) return p.name
  if (opts.full && !same(nick, p.name)) return `${nick} (${p.name})`
  return nick
}

/** The Google name as a second line (Members page for Leaders/Advisers), or null when not needed. */
export function fullNameLine(p: Named, viewerRole: MemberRole): string | null {
  if (!seesFullNames(viewerRole) || p.name === DELETED_NAME) return null
  const nick = p.nickname?.trim()
  return nick && !same(nick, p.name) ? p.name : null
}

/** Leaders and Advisers also see Google names where it matters for grading. */
export function seesFullNames(viewerRole: MemberRole | null | undefined): boolean {
  return viewerRole === "leader" || viewerRole === "adviser"
}

type AvatarFields = {
  id: string
  image?: string | null
  avatarSource?: AvatarSource | string | null
  avatarKey?: string | null
}

/** Short cache-buster from the object key's uuid (changes when the photo changes). */
export function avatarVersion(key: string): string {
  return key
    .replace(/^avatars\//, "")
    .replace(/-/g, "")
    .slice(0, 8)
}

/**
 * Where the avatar image loads from: an uploaded photo goes through `/api/avatar/<id>` (which checks
 * the viewer may see it); the Google photo loads from Google as before; "none" → null (initials).
 */
export function avatarUrl(u: AvatarFields): string | null {
  const source = u.avatarSource ?? "google"
  if (source === "upload") {
    return u.avatarKey ? `/api/avatar/${u.id}?v=${avatarVersion(u.avatarKey)}` : null
  }
  if (source === "none") return null
  return u.image ?? null
}

/**
 * Uploaded photos: yourself, or someone you share a project with (both active members). A photo
 * the person hid (Account › Privacy) is only theirs to see.
 */
export function canSeeAvatar(input: {
  viewerId: string
  targetId: string
  targetDeleted: boolean
  sharesActiveProject: boolean
  hidden?: boolean
}): boolean {
  if (input.targetDeleted) return false
  if (input.viewerId === input.targetId) return true
  return !input.hidden && input.sharesActiveProject
}

/** Client-side check of the picked file, before cropping. */
export function checkPickedPhoto(file: { type: string; size: number }): string | null {
  if (!(PHOTO_PICK_TYPES as readonly string[]).includes(file.type.toLowerCase())) {
    return PHOTO_TYPE_ERROR
  }
  if (file.size > PHOTO_PICK_MAX_BYTES) return PHOTO_TOO_BIG
  return null
}

export type ProfileView = {
  /** Account page buttons. */
  showUseGoogle: boolean
  showRemove: boolean
  changeLabel: "Change photo" | "Upload photo"
}

/** Which photo buttons show on /account. */
export function profileView(u: {
  image?: string | null
  avatarSource?: string | null
  avatarKey?: string | null
}): ProfileView {
  const source = u.avatarSource ?? "google"
  const hasPhoto =
    (source === "upload" && Boolean(u.avatarKey)) || (source === "google" && Boolean(u.image))
  return {
    showUseGoogle: source !== "google" && Boolean(u.image),
    showRemove: hasPhoto,
    changeLabel: hasPhoto ? "Change photo" : "Upload photo",
  }
}

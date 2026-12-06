import { type AnyColumn, sql, type SQL } from "drizzle-orm"

// Select helpers so every screen shows the same name and photo (see features/profile/service.ts
// displayName/avatarUrl, which these mirror). Work with `user` or any alias of it.
type UserTable = Record<
  "id" | "name" | "image" | "nickname" | "avatarKey" | "avatarSource",
  AnyColumn
>

/** Nickname if set, else the Google name. Deleted accounts have no nickname → "Deleted user". */
export function personName(u: UserTable): SQL<string> {
  return sql<string>`coalesce(nullif(btrim(${u.nickname}), ''), ${u.name})`
}

/**
 * Avatar URL (as others see it): hidden → null (initials); uploaded photo → `/api/avatar/<id>?v=<first 8 hex of the key uuid>` (route checks who
 * may see it); Google photo → its URL; none → null (initials).
 */
export function personImage(u: UserTable): SQL<string | null> {
  // Hidden photo (Account › Privacy) → initials for everyone else. user_preference has no "id"
  // column, so the outer user id can't bind to it by mistake.
  return sql<string | null>`case
    when exists (select 1 from user_preference up where up.user_id = ${u.id} and up.hide_photo)
      then null
    when ${u.avatarSource} = 'upload' and ${u.avatarKey} is not null
      then '/api/avatar/' || ${u.id} || '?v=' || left(replace(substr(${u.avatarKey}, 9), '-', ''), 8)
    when ${u.avatarSource} = 'none' then null
    else ${u.image} end`
}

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
 * Avatar URL: uploaded photo → `/api/avatar/<id>?v=<first 8 hex of the key uuid>` (route checks who
 * may see it); Google photo → its URL; none → null (initials).
 */
export function personImage(u: UserTable): SQL<string | null> {
  return sql<string | null>`case
    when ${u.avatarSource} = 'upload' and ${u.avatarKey} is not null
      then '/api/avatar/' || ${u.id} || '?v=' || left(replace(substr(${u.avatarKey}, 9), '-', ''), 8)
    when ${u.avatarSource} = 'none' then null
    else ${u.image} end`
}

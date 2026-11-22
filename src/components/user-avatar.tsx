import { UserX } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { isDeletedName } from "@/features/account/service"
import { cn } from "@/lib/utils"

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  const first = parts[0][0] ?? ""
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : ""
  return (first + last).toUpperCase()
}

export function UserAvatar({
  name,
  image,
  className,
}: {
  name: string
  image?: string | null
  className?: string
}) {
  if (isDeletedName(name)) {
    // Neutral avatar for deleted accounts (no photo, no initials).
    return (
      <Avatar className={cn("size-7", className)} title={name}>
        <AvatarFallback className="bg-muted text-muted-foreground">
          <UserX className="size-[55%]" aria-hidden />
        </AvatarFallback>
      </Avatar>
    )
  }
  return (
    <Avatar className={cn("size-7", className)} title={name}>
      {image ? <AvatarImage src={image} alt="" referrerPolicy="no-referrer" /> : null}
      <AvatarFallback className="bg-primary/12 text-[11px] font-semibold text-primary">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}

/** Overlapping avatars, max 4, then "+3". */
export function AvatarStack({
  people,
  max = 4,
}: {
  people: { id: string; name: string; image?: string | null }[]
  max?: number
}) {
  const shown = people.slice(0, max)
  const extra = people.length - shown.length
  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((p) => (
        <UserAvatar key={p.id} name={p.name} image={p.image} className="ring-2 ring-card" />
      ))}
      {extra > 0 ? (
        <span className="tabular z-10 inline-flex size-7 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground ring-2 ring-card">
          +{extra}
        </span>
      ) : null}
    </div>
  )
}

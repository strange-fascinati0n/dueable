import { cn } from "@/lib/utils"

/** Small line illustration: a stacked card with a check, in accent/secondary. */
function Illustration() {
  return (
    <svg width="96" height="72" viewBox="0 0 96 72" fill="none" aria-hidden className="mx-auto">
      <rect
        x="18"
        y="10"
        width="60"
        height="44"
        rx="8"
        className="stroke-muted-foreground/40"
        strokeWidth="1.5"
      />
      <rect
        x="10"
        y="18"
        width="60"
        height="44"
        rx="8"
        className="fill-card stroke-muted-foreground/70"
        strokeWidth="1.5"
      />
      <path
        d="M22 34h28M22 44h18"
        className="stroke-muted-foreground/50"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="58" cy="50" r="10" className="fill-primary/12 stroke-primary" strokeWidth="1.5" />
      <path
        d="M53.5 50.5l3 3 6-6.5"
        className="stroke-primary"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function EmptyState({
  title,
  children,
  illustration = true,
  className,
}: {
  title: string
  children?: React.ReactNode
  illustration?: boolean
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-center gap-4 px-4 py-12 text-center", className)}>
      {illustration ? <Illustration /> : null}
      <p className="text-lead text-foreground">{title}</p>
      {children ? (
        <div className="flex flex-wrap items-center justify-center gap-3">{children}</div>
      ) : null}
    </div>
  )
}

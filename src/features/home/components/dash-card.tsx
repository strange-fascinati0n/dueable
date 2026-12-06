import type { LucideIcon } from "lucide-react"
import { ChevronRight } from "lucide-react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** One dashboard card: icon + title row (optional right-side control), body, optional footer link. */
export function DashCard({
  icon: Icon,
  title,
  subtitle,
  badge,
  action,
  footer,
  className,
  children,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
  /** After the title (e.g. the AI badge). */
  badge?: React.ReactNode
  action?: React.ReactNode
  footer?: { label: string; href: string }
  className?: string
  children: React.ReactNode
}) {
  return (
    <Card className={cn("min-w-0 gap-4 p-4 shadow-card", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="flex min-w-0 flex-[1_1_13rem] items-center gap-2 text-lead font-semibold">
          <Icon className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
          <span className="truncate">{title}</span>
          {badge}
          {subtitle ? (
            <span className="truncate text-sm font-normal text-muted-foreground">· {subtitle}</span>
          ) : null}
        </h2>
        {action}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      {footer ? <FooterLink {...footer} /> : null}
    </Card>
  )
}

export function FooterLink({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      data-print="hide"
      className="-my-2 inline-flex min-h-11 items-center gap-0.5 self-start text-sm text-primary underline-offset-4 hover:underline"
    >
      {label}
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  )
}

/** Plain-text empty state inside a card (the page's big EmptyState is for whole screens). */
export function CardEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex flex-1 items-center justify-center py-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

// --- Skeletons (same shapes as the cards) -------------------------------------------------

function SkeletonShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <Card className={cn("min-w-0 gap-4 p-4 shadow-card", className)} aria-hidden>
      <Skeleton className="h-6 w-40" />
      {children}
    </Card>
  )
}

export function StatSkeleton() {
  return (
    <Card className="min-h-36 gap-3 p-3 shadow-card sm:p-4" aria-hidden>
      <div className="flex items-center gap-2">
        <Skeleton className="size-9 rounded-lg" />
        <Skeleton className="h-4 w-20" />
      </div>
      <Skeleton className="h-8 w-14" />
      <Skeleton className="h-6 w-28 rounded-full" />
    </Card>
  )
}

export function ChartSkeleton({ className }: { className?: string }) {
  return (
    <SkeletonShell className={className}>
      <Skeleton className="h-56 w-full" />
    </SkeletonShell>
  )
}

export function RingSkeleton({ className }: { className?: string }) {
  return (
    <SkeletonShell className={className}>
      <div className="flex items-center gap-6">
        <Skeleton className="size-32 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-4 w-full max-w-32" />
          ))}
        </div>
      </div>
    </SkeletonShell>
  )
}

export function ListSkeleton({ className, rows = 4 }: { className?: string; rows?: number }) {
  return (
    <SkeletonShell className={className}>
      <div className="flex flex-col gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    </SkeletonShell>
  )
}

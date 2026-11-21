import { Skeleton } from "@/components/ui/skeleton"

export default function CalendarLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading calendar">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-10 w-56" />
      </div>
      <Skeleton className="h-10 w-full max-w-md" />
      <div className="hidden grid-cols-7 gap-px overflow-hidden rounded-xl border md:grid">
        {Array.from({ length: 42 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-none" />
        ))}
      </div>
      <div className="flex flex-col gap-3 md:hidden">
        <Skeleton className="h-16 w-full" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  )
}

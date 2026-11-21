import { Skeleton } from "@/components/ui/skeleton"

export default function InsightsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading insights">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-10 w-72" />
      </div>
      <Skeleton className="h-7 w-40" />
      <Skeleton className="hidden h-64 w-full rounded-xl md:block" />
      <div className="flex flex-col gap-3 md:hidden">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  )
}

import { Skeleton } from "@/components/ui/skeleton"

export default function ActivityLogLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading activity log">
      <Skeleton className="h-10 w-64" />
      <div className="flex max-w-3xl flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    </div>
  )
}

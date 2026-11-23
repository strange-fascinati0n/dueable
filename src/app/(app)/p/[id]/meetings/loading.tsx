import { Skeleton } from "@/components/ui/skeleton"

export default function MeetingsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading meetings">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-10 w-40" />
      </div>
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  )
}

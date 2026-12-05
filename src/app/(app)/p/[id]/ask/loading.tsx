import { Skeleton } from "@/components/ui/skeleton"

export default function AskLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading Ask Dueable">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-9 w-2/3 self-end" />
      <Skeleton className="h-16 w-5/6" />
      <Skeleton className="h-9 w-1/2 self-end" />
      <Skeleton className="mt-auto h-11 w-full" />
    </div>
  )
}

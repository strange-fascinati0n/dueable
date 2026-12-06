import { Skeleton } from "@/components/ui/skeleton"

export default function PrivacyLoading() {
  return (
    <div className="flex max-w-2xl flex-col gap-6" aria-busy="true" aria-label="Loading privacy">
      <Skeleton className="h-10 w-64" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-48 w-full rounded-xl" />
      ))}
    </div>
  )
}

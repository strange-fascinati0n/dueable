import { Skeleton } from "@/components/ui/skeleton"

export default function ProjectsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading your projects">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-10 w-48 rounded-lg" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-28 w-full rounded-xl" />
      ))}
    </div>
  )
}

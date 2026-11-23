import { Skeleton } from "@/components/ui/skeleton"

export default function ChatLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading chat">
      <Skeleton className="h-9 w-28" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className={i % 2 ? "flex justify-end" : "flex gap-2"}>
          {i % 2 ? null : <Skeleton className="size-8 rounded-full" />}
          <Skeleton className="h-12 w-2/3 max-w-md rounded-2xl" />
        </div>
      ))}
      <Skeleton className="mt-auto h-11 w-full" />
    </div>
  )
}

import { Skeleton } from "@/components/ui/skeleton";

export function PostContentSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      <Skeleton className="h-3.5 w-[92%]" />
      <Skeleton className="h-3.5 w-[78%]" />
      <Skeleton className="h-3.5 w-[55%]" />
    </div>
  );
}

/** Loading placeholder shaped like a PostCard. */
export function PostSkeleton() {
  return (
    <div className="px-4 py-4 sm:px-5" aria-hidden="true">
      <div className="flex items-center gap-3">
        <Skeleton className="h-[42px] w-[42px] rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <div className="mt-4">
        <PostContentSkeleton />
      </div>
    </div>
  );
}

export function PostListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-panel)] bg-sidebar" role="status" aria-label="Loading posts">
      {Array.from({ length: count }, (_, index) => (
        <PostSkeleton key={index} />
      ))}
    </div>
  );
}

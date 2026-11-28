import { Skeleton } from "@/components/ui/skeleton";

export function ProfileSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar" aria-busy="true" aria-label="Loading profile">
      <Skeleton className="h-36 w-full rounded-none sm:h-44" />
      <div className="px-5 pb-6">
        <Skeleton className="-mt-10 h-[84px] w-[84px] rounded-full border-4 border-sidebar" />
        <Skeleton className="mt-4 h-7 w-48" />
        <Skeleton className="mt-3 h-4 w-64" />
      </div>
    </div>
  );
}

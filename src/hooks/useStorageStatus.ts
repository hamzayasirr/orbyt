"use client";

import { useQuery } from "@tanstack/react-query";

export type StorageReason = "auth_not_configured" | "storage_not_configured" | "registry_not_configured";

/** Whether this deployment can accept profile uploads (no secrets exposed). */
export function useStorageStatus() {
  const query = useQuery({
    queryKey: ["storage-status"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<{ enabled: boolean; postsEnabled?: boolean; bountiesEnabled?: boolean; commentsEnabled?: boolean; reasons: StorageReason[] }> => {
      const response = await fetch("/api/storage/status", { cache: "no-store" });
      if (!response.ok) throw new Error("status unavailable");
      return response.json();
    },
  });
  return {
    isLoading: query.isLoading,
    enabled: query.data?.enabled ?? false,
    /** Uploads enabled AND a PostRegistry configured on the server. */
    postsEnabled: query.data?.postsEnabled ?? false,
    /** Uploads enabled AND a BountyEscrow configured on the server. */
    bountiesEnabled: query.data?.bountiesEnabled ?? false,
    /** Uploads enabled AND SocialInteractions configured on the server. */
    commentsEnabled: query.data?.commentsEnabled ?? false,
    reasons: query.data?.reasons ?? [],
    isError: query.isError,
  };
}

export const STORAGE_UNAVAILABLE_MESSAGE =
  "Profile editing isn't available on this deployment yet. Your profile is still visible to everyone.";

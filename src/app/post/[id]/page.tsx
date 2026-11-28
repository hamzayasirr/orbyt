import { Suspense } from "react";
import type { Metadata } from "next";
import { ContextSection } from "@/components/layout/ContextSection";
import { PageWorkspace } from "@/components/layout/PageWorkspace";
import { PostListSkeleton } from "@/components/social/PostSkeleton";
import { PostPage } from "@/components/social/PostPage";

export const metadata: Metadata = {
  title: "Post",
};

function PostContext() {
  return (
    <ContextSection title="About posts">
      <div className="space-y-3 text-[13px] leading-relaxed text-foreground-secondary">
        <p>Post content is stored on IPFS. Its author and publication time are registered on Avalanche Fuji.</p>
        <p>On-chain registration proves who published a post and when, not that its content is true or safe.</p>
      </div>
    </ContextSection>
  );
}

/**
 * Public post page. The post is read client-side from PostRegistry and IPFS,
 * so it works without a wallet. Post IDs are scoped to the configured
 * PostRegistry on Avalanche Fuji.
 */
export default function PostRoute() {
  return (
    <PageWorkspace title="Post" layoutMode="feed" contextPanel={<PostContext />}>
      <Suspense fallback={<PostListSkeleton count={1} />}>
        <PostPage />
      </Suspense>
    </PageWorkspace>
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, EyeOff, FileQuestion, Sparkles } from "lucide-react";
import { parsePostId } from "@/config/posts";
import { PostCard } from "@/components/social/PostCard";
import { Discussion } from "@/components/interactions/Discussion";
import { CONTENT_TYPE } from "@/config/interactions";
import { PostListSkeleton } from "@/components/social/PostSkeleton";
import { PostUnavailable } from "@/components/social/PostUnavailable";
import { Button } from "@/components/ui/button";
import { POST_REGISTRY_STATUS_MESSAGE, usePostRecord } from "@/hooks/usePosts";

/** /post/[id]: one post, resolved from PostRegistry + IPFS. No wallet needed. */
export function PostPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const postId = parsePostId(params?.id);
  const record = usePostRecord(postId);

  const back = (
    <button
      type="button"
      onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
      className="mb-3 inline-flex cursor-pointer items-center gap-2 rounded-full px-2 py-1 font-display text-sm font-medium text-foreground-secondary transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back
    </button>
  );
  const home = (
    <Button variant="secondary" size="md" pill asChild>
      <Link href="/">Back to home</Link>
    </Button>
  );

  let body;
  if (postId === null) {
    body = <PostUnavailable icon={FileQuestion} title="Post not found" description="That isn't a valid post link." action={home} />;
  } else if (record.status === "loading") {
    body = <PostListSkeleton count={1} />;
  } else if (record.status === "unavailable") {
    body = <PostUnavailable icon={Sparkles} title="Posts aren't available yet" description={POST_REGISTRY_STATUS_MESSAGE[record.reason]} action={home} />;
  } else if (record.status === "error") {
    body = (
      <PostUnavailable
        icon={AlertCircle}
        title="Couldn't load this post"
        description="We couldn't reach Avalanche Fuji. Please try again."
        action={
          <Button variant="secondary" size="md" pill onClick={record.retry}>
            Try again
          </Button>
        }
      />
    );
  } else if (record.status === "not_found") {
    body = <PostUnavailable icon={FileQuestion} title="Post not found" description={`There's no post #${postId.toString()} on ORBYT yet.`} action={home} />;
  } else if (record.post.hidden) {
    body = (
      <PostUnavailable
        icon={EyeOff}
        title="This post was hidden"
        description="Its author hid this post. The on-chain record still exists, but ORBYT doesn't display hidden posts."
        action={home}
      />
    );
  } else {
    body = (
      <div className="space-y-5">
        <div className="overflow-hidden rounded-[var(--radius-panel)] bg-sidebar">
          <PostCard post={record.post} variant="detail" />
        </div>
        <Discussion contentType={CONTENT_TYPE.post} contentId={record.post.id} />
      </div>
    );
  }

  return (
    <div>
      {back}
      {body}
    </div>
  );
}

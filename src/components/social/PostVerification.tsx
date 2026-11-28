"use client";

import type { ReactNode } from "react";
import { Check, Copy, ExternalLink, Info, Loader2 } from "lucide-react";
import { ACTIVE_CHAIN, getExplorerAddressUrl, getExplorerTxUrl } from "@/config/chains";
import { POST_REGISTRY } from "@/config/posts";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCopyToClipboard } from "@/hooks/useCopyToClipboard";
import { formatFullDate } from "@/hooks/useNow";
import { usePostCreationTx } from "@/hooks/usePosts";
import { shortenAddress } from "@/lib/blockchain/format";
import { resolveIpfsGatewayUrls } from "@/lib/storage/gateway";
import { parseIpfsUri } from "@/lib/storage/ipfs";
import type { OnChainPost } from "@/types/post";

/**
 * Discreet on-chain verification details for a post. Everything shown is read
 * from PostRegistry / the chain; the publication tx is either remembered from
 * this browser's publish or located on-chain, never invented.
 */
export function PostVerification({ post, open, onOpenChange }: { post: OnChainPost; open: boolean; onOpenChange: (open: boolean) => void }) {
  const tx = usePostCreationTx(post, open);
  const cidCopy = useCopyToClipboard();
  const authorCopy = useCopyToClipboard();
  const ref = parseIpfsUri(post.metadataURI);
  const gatewayUrl = resolveIpfsGatewayUrls(post.metadataURI)[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <DialogTitle>On-chain record</DialogTitle>
          <DialogDescription>This post&apos;s authorship and content reference are registered on Avalanche.</DialogDescription>
        </DialogHeader>

        <dl className="mt-5 space-y-3 text-sm">
          <Row label="Post ID">#{post.id.toString()}</Row>
          <Row label="Author">
            <button
              type="button"
              onClick={() => void authorCopy.copy(post.author)}
              title={post.author}
              className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs hover:text-foreground"
            >
              {shortenAddress(post.author, 8, 6)}
              {authorCopy.copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          </Row>
          <Row label="Published">{formatFullDate(post.createdAt)}</Row>
          {post.updatedAt ? <Row label="Updated">{formatFullDate(post.updatedAt)}</Row> : null}
          <Row label="Content (CID)">
            {ref ? (
              <button
                type="button"
                onClick={() => void cidCopy.copy(ref.cid)}
                title={post.metadataURI}
                className="inline-flex max-w-[220px] cursor-pointer items-center gap-1.5 font-mono text-xs hover:text-foreground"
              >
                <span className="truncate">{ref.cid}</span>
                {cidCopy.copied ? <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
              </button>
            ) : (
              <span className="text-xs text-warning">Invalid reference</span>
            )}
          </Row>
          <Row label="Network">{ACTIVE_CHAIN.name}</Row>
          <Row label="Registry">
            {POST_REGISTRY.address ? <span className="font-mono text-xs">{shortenAddress(POST_REGISTRY.address, 8, 6)}</span> : "—"}
          </Row>
          <Row label="Transaction">
            {tx.isLoading ? (
              <span className="inline-flex items-center gap-1.5 text-xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Looking it up…
              </span>
            ) : tx.hash ? (
              <a href={getExplorerTxUrl(tx.hash)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-mono text-xs text-primary-soft hover:underline">
                {shortenAddress(tx.hash, 10, 8)}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <span className="text-xs">Not found. Use the registry contract link below.</span>
            )}
          </Row>
        </dl>

        <div className="mt-5 flex flex-wrap gap-2">
          {gatewayUrl ? (
            <ActionLink href={gatewayUrl}>View content on IPFS</ActionLink>
          ) : null}
          {POST_REGISTRY.address ? <ActionLink href={getExplorerAddressUrl(POST_REGISTRY.address)}>Registry contract</ActionLink> : null}
          {tx.hash ? <ActionLink href={getExplorerTxUrl(tx.hash)}>Publication transaction</ActionLink> : null}
        </div>

        <p className="mt-5 flex gap-2 rounded-[var(--radius-card)] bg-surface px-3 py-2.5 text-xs leading-relaxed text-foreground-secondary">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          This proves which wallet published this content reference and when. It doesn&apos;t mean the post is true, original or safe,
          that the author is a verified person, or that the content will stay available forever.
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="shrink-0 text-foreground-secondary">{label}</dt>
      <dd className="min-w-0 text-right text-foreground">{children}</dd>
    </div>
  );
}

function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-display text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
    >
      {children}
      <ExternalLink className="h-3 w-3" aria-hidden="true" />
    </a>
  );
}

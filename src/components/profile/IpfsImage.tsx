"use client";

import { useState, type ReactNode } from "react";
import { resolveIpfsGatewayUrls } from "@/lib/storage/gateway";
import { cn } from "@/lib/utils/cn";

interface IpfsImageProps {
  uri: string | undefined;
  alt: string;
  className?: string;
  /** Rendered when the URI is missing/invalid or every gateway fails. */
  fallback: ReactNode;
  /** "cover" fills and crops (default); "contain" shows the whole image. */
  fit?: "cover" | "contain";
  /** Load immediately instead of when scrolled into view. */
  eager?: boolean;
}

/**
 * Displays an `ipfs://` image through the approved gateway list, moving to
 * the next gateway on error and finally to `fallback`. Never renders a URL
 * taken directly from metadata.
 */
export function IpfsImage({ uri, alt, className, fallback, fit = "cover", eager = false }: IpfsImageProps) {
  const urls = resolveIpfsGatewayUrls(uri);
  const [state, setState] = useState({ uri, index: 0, loaded: false });

  // Reset when the reference changes (derived during render, no effect needed).
  const current = state.uri === uri ? state : { uri, index: 0, loaded: false };
  if (current !== state) setState(current);

  if (urls.length === 0 || current.index >= urls.length) return <>{fallback}</>;

  return (
    <span className={cn("relative block overflow-hidden", className)}>
      {!current.loaded ? <span className="absolute inset-0">{fallback}</span> : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- IPFS gateway content, sizes fixed by the container */}
      <img
        key={urls[current.index]}
        src={urls[current.index]}
        alt={alt}
        referrerPolicy="no-referrer"
        decoding="async"
        loading={eager ? "eager" : "lazy"}
        onLoad={() => setState({ ...current, loaded: true })}
        onError={() => setState({ ...current, index: current.index + 1, loaded: false })}
        className={cn(
          "h-full w-full transition-opacity duration-200",
          fit === "contain" ? "object-contain" : "object-cover",
          current.loaded ? "opacity-100" : "opacity-0"
        )}
      />
    </span>
  );
}

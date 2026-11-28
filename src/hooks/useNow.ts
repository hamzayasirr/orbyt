"use client";

import { useSyncExternalStore } from "react";

/**
 * Current time in Unix seconds, refreshed every 30 s while anything is
 * subscribed. Read through an external store so render stays pure. The
 * server snapshot is 0 (callers show absolute dates until hydrated).
 */
let nowSeconds = Math.floor(Date.now() / 1000);
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  nowSeconds = Math.floor(Date.now() / 1000);
  if (!timer) {
    timer = setInterval(() => {
      nowSeconds = Math.floor(Date.now() / 1000);
      listeners.forEach((notify) => notify());
    }, 30_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useNowSeconds(): number {
  return useSyncExternalStore(
    subscribe,
    () => nowSeconds,
    () => 0
  );
}

/** Compact social timestamp: "now", "5m", "3h", "2d", "Mar 4", "Mar 4, 2025". */
export function formatPostTime(createdAt: number, now: number): string {
  const date = new Date(createdAt * 1000);
  if (now > 0) {
    const diff = Math.max(0, now - createdAt);
    if (diff < 60) return "now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m`;
    if (diff < 86_400) return `${Math.floor(diff / 3600)}h`;
    if (diff < 7 * 86_400) return `${Math.floor(diff / 86_400)}d`;
    if (new Date(now * 1000).getFullYear() === date.getFullYear()) {
      return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    }
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function formatFullDate(createdAt: number): string {
  return new Date(createdAt * 1000).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" });
}

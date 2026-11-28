"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import type { UsernameAvailabilityState } from "@/hooks/useSocialRegistry";
import { USERNAME_MAX_LENGTH } from "@/lib/identity/username";
import { cn } from "@/lib/utils/cn";

interface UsernameFieldProps {
  value: string;
  onChange: (value: string) => void;
  state: UsernameAvailabilityState;
  disabled?: boolean;
}

/** Large @-prefixed username input with live availability feedback. */
export function UsernameField({ value, onChange, state, disabled }: UsernameFieldProps) {
  const tone =
    state.status === "available"
      ? "text-success"
      : state.status === "taken" || state.status === "invalid" || state.status === "error"
        ? "text-destructive"
        : state.status === "registry_unavailable"
          ? "text-warning"
          : "text-foreground-secondary";

  return (
    <div>
      <label htmlFor="orbyt-username" className="font-display text-xs font-medium text-foreground-secondary">
        Username
      </label>
      <div
        className={cn(
          "mt-1.5 flex items-center rounded-[var(--radius-card)] border bg-background px-4 transition-colors focus-within:border-primary/60",
          state.status === "available" ? "border-success/40" : "border-border-subtle"
        )}
      >
        <span aria-hidden="true" className="font-display text-xl font-semibold text-muted">
          @
        </span>
        <input
          id="orbyt-username"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/^@+/, "").toLowerCase())}
          maxLength={USERNAME_MAX_LENGTH + 4}
          placeholder="yourname"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
          aria-describedby="orbyt-username-status"
          aria-invalid={state.status === "invalid" || state.status === "taken"}
          className="w-full bg-transparent py-3.5 pl-1 font-display text-xl font-semibold text-foreground placeholder:text-muted focus:outline-none disabled:opacity-60"
        />
        <span className="shrink-0" aria-hidden="true">
          {state.status === "checking" ? (
            <Loader2 className="h-4 w-4 animate-spin text-foreground-secondary" />
          ) : state.status === "available" ? (
            <CheckCircle2 className="h-5 w-5 text-success" />
          ) : state.status === "taken" || state.status === "invalid" || state.status === "error" ? (
            <AlertCircle className="h-5 w-5 text-destructive" />
          ) : null}
        </span>
      </div>
      <p id="orbyt-username-status" role="status" className={cn("mt-2 text-xs", tone)}>
        {state.message}
      </p>
      <p className="mt-1 text-[11px] text-muted">
        3–24 characters: lowercase letters, numbers and underscores.
      </p>
    </div>
  );
}

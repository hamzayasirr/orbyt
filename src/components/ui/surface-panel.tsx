import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface SurfacePanelProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "recessed";
}

const surfaceVariants = {
  default: "bg-surface border border-border-subtle",
  elevated: "bg-sidebar border border-border",
  recessed: "bg-background border border-border-subtle",
} as const;

export function SurfacePanel({
  className,
  variant = "default",
  ...props
}: SurfacePanelProps) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-card)] transition-colors duration-150",
        surfaceVariants[variant],
        className
      )}
      {...props}
    />
  );
}

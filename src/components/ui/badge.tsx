import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "bg-surface text-foreground-secondary border-border-subtle",
        primary: "bg-primary text-primary-foreground border-transparent font-semibold",
        soft: "bg-primary-muted text-primary-soft border-primary/25",
        success: "bg-success-muted text-success border-success/25",
        warning: "bg-warning-muted text-warning border-warning/25",
        destructive: "bg-destructive-muted text-destructive border-destructive/25",
        outline: "bg-transparent text-foreground-secondary border-border",
      },
      size: {
        sm: "px-2 py-0.5 text-[11px] leading-4",
        md: "px-2.5 py-1 text-xs leading-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({
  className,
  variant,
  size,
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size, className }))} {...props}>
      {dot ? (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-current opacity-90"
        />
      ) : null}
      {children}
    </span>
  );
}

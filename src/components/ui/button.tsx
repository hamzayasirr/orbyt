import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center font-display whitespace-nowrap select-none cursor-pointer transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 disabled:active:scale-100",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground font-semibold hover:bg-primary-hover shadow-[0_6px_20px_rgba(255,55,199,0.16)]",
        secondary:
          "bg-surface text-foreground font-medium border border-border hover:bg-surface-hover",
        soft:
          "bg-primary-muted text-primary-soft font-medium border border-primary/25 hover:bg-primary-muted/85",
        outline:
          "bg-transparent text-foreground font-medium border border-border hover:bg-surface",
        ghost:
          "bg-transparent text-foreground-secondary font-medium hover:bg-surface-hover hover:text-foreground",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-[var(--radius-control)] gap-1.5",
        md: "h-10 px-4 text-sm rounded-[var(--radius-button)] gap-2",
        lg: "h-11 px-5 text-sm rounded-[var(--radius-button)] gap-2",
        icon: "h-9 w-9 rounded-[var(--radius-button)]",
        "icon-sm": "h-8 w-8 rounded-[var(--radius-control)]",
      },
      pill: {
        true: "rounded-full",
        false: "",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
      pill: false,
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, pill, asChild = false, type = "button", ...props }, ref) => {
    const Comp = asChild ? Slot.Root : "button";
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size, pill, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export interface IconButtonProps
  extends Omit<ButtonProps, "size" | "aria-label"> {
  "aria-label": string;
  size?: "icon" | "icon-sm";
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ variant = "ghost", size = "icon", ...props }, ref) => {
    return <Button ref={ref} variant={variant} size={size} {...props} />;
  }
);
IconButton.displayName = "IconButton";

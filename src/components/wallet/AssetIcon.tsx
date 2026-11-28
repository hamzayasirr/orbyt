import { cn } from "@/lib/utils/cn";

interface AssetIconProps {
  asset: "ORBT" | "AVAX";
  size?: number;
  className?: string;
}

/**
 * Circular asset icons.
 * - ORBT: pink coin with the dark ORBYT orbit mark (same geometry as BrandMark).
 * - AVAX: neutral red coin with an "A" monogram (no third-party logo artwork).
 */
export function AssetIcon({ asset, size = 40, className }: AssetIconProps) {
  if (asset === "ORBT") {
    return (
      <svg
        role="img"
        aria-label="ORBT"
        width={size}
        height={size}
        viewBox="0 0 40 40"
        className={cn("shrink-0", className)}
      >
        <circle cx="20" cy="20" r="20" className="fill-primary" />
        <g className="text-background" transform="translate(4 4)">
          <circle cx="16" cy="16" r="5.5" fill="currentColor" />
          <ellipse
            cx="16"
            cy="16"
            rx="12.5"
            ry="4.8"
            transform="rotate(-28 16 16)"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <circle cx="26.4" cy="10.6" r="2.1" fill="currentColor" />
        </g>
      </svg>
    );
  }

  return (
    <span
      role="img"
      aria-label="AVAX"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-destructive font-display font-bold text-background",
        className
      )}
    >
      A
    </span>
  );
}

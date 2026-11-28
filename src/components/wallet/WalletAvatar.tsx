import { Wallet } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface WalletAvatarProps {
  address?: string;
  size?: number;
  className?: string;
}

/** Derives stable visual parameters from the address bytes (no randomness). */
function seedFromAddress(address: string): number[] {
  const hex = address.toLowerCase().replace(/^0x/, "").padEnd(40, "0");
  const bytes: number[] = [];
  for (let i = 0; i < 40; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  return bytes;
}

/**
 * Deterministic wallet avatar: the same address always renders the same
 * gradient + orbit pattern. Falls back to a neutral wallet glyph when
 * no address is available.
 */
export function WalletAvatar({ address, size = 40, className }: WalletAvatarProps) {
  if (!address) {
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-primary-muted text-primary-soft",
          className
        )}
      >
        <Wallet style={{ width: size * 0.42, height: size * 0.42 }} />
      </span>
    );
  }

  const b = seedFromAddress(address);
  const hueA = Math.round((b[0] / 255) * 360);
  const hueB = (hueA + 40 + Math.round((b[1] / 255) * 120)) % 360;
  const angle = Math.round((b[2] / 255) * 360);
  const dotX = 20 + Math.round((b[3] / 255) * 60);
  const dotY = 20 + Math.round((b[4] / 255) * 60);
  const ringRotate = Math.round((b[5] / 255) * 180);
  const id = `wa-${address.slice(2, 10)}`;

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={cn("shrink-0 rounded-full", className)}
    >
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${angle} .5 .5)`}>
          <stop offset="0%" stopColor={`hsl(${hueA} 85% 62%)`} />
          <stop offset="100%" stopColor={`hsl(${hueB} 80% 42%)`} />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id})`} />
      <ellipse
        cx="50"
        cy="50"
        rx="44"
        ry="16"
        transform={`rotate(${ringRotate} 50 50)`}
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="4"
      />
      <circle cx={dotX} cy={dotY} r="9" fill="rgba(255,255,255,0.85)" />
    </svg>
  );
}

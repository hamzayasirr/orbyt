import { cn } from "@/lib/utils/cn";

/**
 * Deterministic abstract cover derived from the wallet address (no randomness,
 * no uploaded image). Clearly a generated pattern: soft orbit arcs on the
 * ORBYT surface colors with an address-derived tint.
 */
export function ProfileCover({ address, className }: { address: string; className?: string }) {
  const hex = address.toLowerCase().replace(/^0x/, "").padEnd(40, "0");
  const byte = (i: number) => parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  const hue = Math.round((byte(6) / 255) * 360);
  const hue2 = (hue + 60 + Math.round((byte(7) / 255) * 90)) % 360;
  const cx = 15 + Math.round((byte(8) / 255) * 70);
  const tilt = -20 + Math.round((byte(9) / 255) * 40);
  const id = `pc-${hex.slice(0, 8)}`;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 200"
      preserveAspectRatio="xMidYMid slice"
      className={cn("block h-full w-full", className)}
    >
      <defs>
        <radialGradient id={`${id}-a`} cx={`${cx}%`} cy="30%" r="70%">
          <stop offset="0%" stopColor={`hsl(${hue} 70% 45% / 0.55)`} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
        <radialGradient id={`${id}-b`} cx={`${100 - cx}%`} cy="90%" r="60%">
          <stop offset="0%" stopColor={`hsl(${hue2} 75% 50% / 0.35)`} />
          <stop offset="100%" stopColor="transparent" />
        </radialGradient>
      </defs>
      <rect width="600" height="200" className="fill-surface" />
      <rect width="600" height="200" fill={`url(#${id}-a)`} />
      <rect width="600" height="200" fill={`url(#${id}-b)`} />
      <g transform={`rotate(${tilt} 300 100)`} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5">
        <ellipse cx="300" cy="100" rx="260" ry="70" />
        <ellipse cx="300" cy="100" rx="190" ry="50" />
        <ellipse cx="300" cy="100" rx="120" ry="30" />
      </g>
    </svg>
  );
}

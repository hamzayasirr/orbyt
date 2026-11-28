import {
  Bell,
  Compass,
  Grid2x2,
  Home,
  MessageSquare,
  Trophy,
  User,
  Users,
  Wallet,
} from "lucide-react";
import type { NavIconName } from "@/config/navigation";

interface NavIconProps {
  name: NavIconName;
  className?: string;
}

const ICON_MAP = {
  home: Home,
  bounties: Trophy,
  wallet: Wallet,
  profile: User,
  communities: Users,
  notifications: Bell,
  messages: MessageSquare,
  miniApps: Grid2x2,
} as const;

export function NavIcon({ name, className }: NavIconProps) {
  const Icon = ICON_MAP[name] ?? Compass;
  return <Icon className={className} aria-hidden="true" />;
}

export type NavIconName =
  | "home"
  | "bounties"
  | "wallet"
  | "profile"
  | "communities"
  | "notifications"
  | "messages"
  | "miniApps";

export interface NavDestination {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly icon: NavIconName;
  readonly group: "primary" | "finance" | "account";
  readonly phase: "P0" | "P1" | "P2";
  readonly enabled: boolean;
  readonly description: string;
}

/**
 * Active P0 destinations rendered in desktop sidebar and mobile bottom navigation.
 */
export const PRIMARY_NAV_ITEMS: readonly NavDestination[] = [
  {
    id: "home",
    label: "Home",
    href: "/",
    icon: "home",
    group: "primary",
    phase: "P0",
    enabled: true,
    description: "Chronological social feed and verified community discussions.",
  },
  {
    id: "bounties",
    label: "Explore Bounties",
    href: "/bounties",
    icon: "bounties",
    group: "primary",
    phase: "P0",
    enabled: true,
    description: "Discover and submit work for escrowed token bounties.",
  },
  {
    id: "wallet",
    label: "Wallet",
    href: "/wallet",
    icon: "wallet",
    group: "finance",
    phase: "P0",
    enabled: true,
    description: "Balances, verifiable earnings, transfers, and Fuji activity.",
  },
  {
    id: "profile",
    label: "Profile",
    href: "/profile",
    icon: "profile",
    group: "account",
    phase: "P0",
    enabled: true,
    description: "Wallet-linked identity, onboarding, posts, and followers.",
  },
] as const;

/**
 * Reserved navigation architecture for future P1/P2 expansion.
 * Not rendered as functional links during P0.
 */
export const PLANNED_NAV_ITEMS: readonly NavDestination[] = [
  {
    id: "mini-apps",
    label: "Mini-Apps",
    href: "/mini-apps",
    icon: "miniApps",
    group: "primary",
    phase: "P1",
    enabled: false,
    description: "Discovery hub for wallet-powered mini-applications.",
  },
  {
    id: "communities",
    label: "Communities",
    href: "/communities",
    icon: "communities",
    group: "primary",
    phase: "P2",
    enabled: false,
    description: "Interest-based groups and community governance.",
  },
  {
    id: "notifications",
    label: "Notifications",
    href: "/notifications",
    icon: "notifications",
    group: "account",
    phase: "P2",
    enabled: false,
    description: "Activity alerts for mentions, tips, and bounty updates.",
  },
  {
    id: "messages",
    label: "Messages",
    href: "/messages",
    icon: "messages",
    group: "account",
    phase: "P2",
    enabled: false,
    description: "Wallet-authenticated direct messaging.",
  },
] as const;

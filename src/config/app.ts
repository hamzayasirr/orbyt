export const APP_CONFIG = {
  /** Centralized product name. */
  name: process.env.NEXT_PUBLIC_APP_NAME || "ORBYT",
  shortName: "ORBYT",
  tagline: "Own your voice. Earn for signal. Build together.",
  description:
    "Decentralized social platform built on Avalanche Fuji C-Chain combining user-owned identity, verifiable content, tipping, and escrowed bounties.",
  hackathonLabel: "Team1 Avalanche",
  pillars: [
    {
      id: "own",
      label: "OWN",
      summary: "Wallet-controlled identity, profile ownership, and content authorship.",
    },
    {
      id: "earn",
      label: "EARN",
      summary: "Direct peer tipping and smart-contract escrowed social bounties.",
    },
    {
      id: "build",
      label: "BUILD",
      summary: "Extensible foundation for wallet-powered social mini-applications.",
    },
  ],
} as const;


import type { Connector } from "wagmi";

export interface KnownWallet {
  readonly id: "core" | "metamask";
  readonly name: string;
  readonly description: string;
  readonly installUrl: string;
  /** EIP-6963 reverse-DNS identifiers announced by the extension. */
  readonly rdns: readonly string[];
  readonly namePattern: RegExp;
}

/** Wallets ORBYT recommends, in display order (Core first: built for Avalanche). */
export const KNOWN_WALLETS: readonly KnownWallet[] = [
  {
    id: "core",
    name: "Core",
    description: "Recommended for Avalanche",
    installUrl: "https://core.app/",
    rdns: ["app.core.extension"],
    namePattern: /^core\b/i,
  },
  {
    id: "metamask",
    name: "MetaMask",
    description: "Popular EVM browser wallet",
    installUrl: "https://metamask.io/",
    rdns: ["io.metamask", "io.metamask.flask", "io.metamask.mmi"],
    namePattern: /^metamask\b/i,
  },
] as const;

export const GENERIC_INJECTED_CONNECTOR_ID = "injected";

/** Matches a wagmi connector (EIP-6963 announced) against a known wallet. */
export function matchKnownWallet(connector: Connector): KnownWallet | undefined {
  const rdns = Array.isArray(connector.rdns)
    ? connector.rdns
    : connector.rdns
      ? [connector.rdns]
      : [];
  return KNOWN_WALLETS.find(
    (wallet) =>
      rdns.some((value) => wallet.rdns.includes(value)) ||
      (connector.id !== GENERIC_INJECTED_CONNECTOR_ID &&
        wallet.namePattern.test(connector.name))
  );
}

export function isCoreConnector(connector: Connector | undefined): boolean {
  return connector ? matchKnownWallet(connector)?.id === "core" : false;
}

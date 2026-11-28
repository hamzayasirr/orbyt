/**
 * Application-level wallet/network state as presented in the UI.
 * Derived from wagmi's connection state in `useWalletIdentity`.
 */
export type WalletNetworkState =
  | "disconnected"
  | "connecting"
  | "reconnecting"
  | "connected"
  | "wrong_network"
  | "switching"
  | "switch_failed";

export type TransactionLifecycleStatus =
  | "idle"
  | "awaiting_signature"
  | "pending"
  | "confirmed"
  | "rejected"
  | "failed";

export interface OnChainTxReference {
  readonly hash: `0x${string}`;
  readonly chainId: number;
  readonly explorerUrl: string;
}

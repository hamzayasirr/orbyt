"use client";

import { useBalance, useConnection } from "wagmi";
import { fujiChain } from "@/lib/blockchain/wagmi";
import { formatTokenAmount, shortenAddress, toChecksumAddress } from "@/lib/blockchain/format";
import { matchKnownWallet } from "@/lib/blockchain/wallets";
import type { WalletNetworkState } from "@/lib/blockchain/types";
import { useWalletUi } from "@/components/providers/WalletUiProvider";

/**
 * Single source of wallet identity for the UI, derived from wagmi state.
 * The address is the connected account's public address. It is NOT proof of
 * ownership for server-side operations (that requires SIWE, see lib/auth).
 */
export function useWalletIdentity() {
  const connection = useConnection();
  const { isSwitching, switchError } = useWalletUi();
  const { address, chainId, connector, status } = connection;

  const isConnected = status === "connected" && Boolean(address);
  const isSupportedNetwork = isConnected && chainId === fujiChain.id;

  // Always read the Fuji balance for the active address (query key includes the
  // address, so switching accounts never shows the previous account's balance).
  const balanceQuery = useBalance({
    address,
    chainId: fujiChain.id,
    query: { enabled: Boolean(address) },
  });

  let networkState: WalletNetworkState;
  if (status === "connecting") networkState = "connecting";
  else if (status === "reconnecting") networkState = "reconnecting";
  else if (!isConnected) networkState = "disconnected";
  else if (isSwitching) networkState = "switching";
  else if (!isSupportedNetwork) networkState = switchError ? "switch_failed" : "wrong_network";
  else networkState = "connected";

  const balanceValue = balanceQuery.data?.value;
  const knownWallet = connector ? matchKnownWallet(connector) : undefined;

  return {
    status,
    networkState,
    isConnected,
    isSupportedNetwork,
    /** Future write actions (transfers, tips, bounties) must check this. */
    canTransact: isSupportedNetwork,
    address: address ? (toChecksumAddress(address) as `0x${string}`) : undefined,
    shortAddress: address ? shortenAddress(address) : undefined,
    chainId,
    connector,
    walletName: knownWallet?.name ?? connector?.name,
    walletIcon: connector?.icon,
    switchError,
    balance: {
      value: balanceValue,
      formatted: balanceValue !== undefined ? formatTokenAmount(balanceValue, 18, 4) : undefined,
      symbol: fujiChain.nativeCurrency.symbol,
      isZero: balanceValue === BigInt(0),
      isLoading: balanceQuery.isLoading,
      isFetching: balanceQuery.isFetching,
      isError: balanceQuery.isError,
      refetch: balanceQuery.refetch,
    },
  };
}

export type WalletIdentity = ReturnType<typeof useWalletIdentity>;

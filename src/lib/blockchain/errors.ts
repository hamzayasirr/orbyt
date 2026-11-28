/**
 * Maps wallet / RPC errors to short, actionable user-facing messages.
 * Never surfaces raw stack traces.
 */
interface ErrorLike {
  name?: string;
  code?: number;
  shortMessage?: string;
  message?: string;
  cause?: unknown;
}

function collectChain(error: unknown): ErrorLike[] {
  const chain: ErrorLike[] = [];
  let current: unknown = error;
  for (let i = 0; i < 6 && current && typeof current === "object"; i += 1) {
    chain.push(current as ErrorLike);
    current = (current as ErrorLike).cause;
  }
  return chain;
}

export type WalletErrorKind =
  | "rejected"
  | "pending"
  | "unsupported_switch"
  | "provider_missing"
  | "already_connected"
  | "unknown";

export function classifyWalletError(error: unknown): WalletErrorKind {
  const chain = collectChain(error);
  const has = (fn: (e: ErrorLike) => boolean) => chain.some(fn);

  if (has((e) => e.code === 4001 || e.name === "UserRejectedRequestError"))
    return "rejected";
  if (has((e) => e.code === -32002 || e.name === "ResourceUnavailableRpcError"))
    return "pending";
  if (
    has(
      (e) =>
        e.name === "SwitchChainNotSupportedError" ||
        e.name === "SwitchChainError" ||
        e.code === 4200 ||
        e.code === 4902
    )
  )
    return "unsupported_switch";
  if (
    has(
      (e) =>
        e.name === "ProviderNotFoundError" || e.name === "ConnectorNotFoundError"
    )
  )
    return "provider_missing";
  if (has((e) => e.name === "ConnectorAlreadyConnectedError"))
    return "already_connected";
  return "unknown";
}

export function getConnectErrorMessage(error: unknown): string {
  switch (classifyWalletError(error)) {
    case "rejected":
      return "You declined the connection request in your wallet.";
    case "pending":
      return "A request is already open in your wallet. Open the extension to continue.";
    case "provider_missing":
      return "This wallet could not be found. Make sure the extension is installed and unlocked.";
    case "already_connected":
      return "This wallet is already connected.";
    default:
      return "We couldn't connect to your wallet. Please try again.";
  }
}

export function getSwitchErrorMessage(error: unknown): string {
  switch (classifyWalletError(error)) {
    case "rejected":
      return "You declined the network switch. ORBYT needs Avalanche Fuji to continue.";
    case "pending":
      return "A network request is already open in your wallet. Open the extension to continue.";
    case "unsupported_switch":
      return "Your wallet couldn't switch automatically. Switch to Avalanche Fuji manually in your wallet.";
    default:
      return "The network switch didn't complete. Try again or switch manually in your wallet.";
  }
}

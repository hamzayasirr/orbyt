/**
 * Formats an EVM address for compact display without mutating underlying value.
 */
export function truncateAddress(
  address: string,
  prefixLength = 6,
  suffixLength = 4
): string {
  if (address.length <= prefixLength + suffixLength + 3) {
    return address;
  }
  return `${address.slice(0, prefixLength)}...${address.slice(-suffixLength)}`;
}

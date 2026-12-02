/**
 * The exact texts people sign in QoreX. `SignedFields.sol` builds the
 * approval and pause texts on chain; all are tested against the shared vectors.
 */

export const EVM_CHAIN_ID = 9800n;

function addr(a: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error(`Not an address: ${a}`);
  return a.toLowerCase();
}

function dec(n: bigint): string {
  if (n < 0n) throw new Error("Numbers in signed texts are never negative");
  return n.toString(10);
}

/** `maat-v1|approve|<chainId>|<pool>|<claimId>|<amount>|<holder>|<nonce>|<expiry>` */
export function approveText(a: { chainId: bigint; pool: string; claimId: bigint; amount: bigint; holder: string; nonce: bigint; expiry: bigint }): string {
  return ["maat-v1", "approve", dec(a.chainId), addr(a.pool), dec(a.claimId), dec(a.amount), addr(a.holder), dec(a.nonce), dec(a.expiry)].join("|");
}

/** `maat-v1|pause|<chainId>|<pool>|<true|false>|<nonce>|<expiry>` */
export function pauseText(a: { chainId: bigint; pool: string; paused: boolean; nonce: bigint; expiry: bigint }): string {
  return ["maat-v1", "pause", dec(a.chainId), addr(a.pool), a.paused ? "true" : "false", dec(a.nonce), dec(a.expiry)].join("|");
}

/** `maat-v1|session|<chainId>|<pool>|<holder>|<nonce>|<expiry>` */
export function sessionText(a: { chainId: bigint; pool: string; holder: string; nonce: bigint; expiry: bigint }): string {
  return ["maat-v1", "session", dec(a.chainId), addr(a.pool), addr(a.holder), dec(a.nonce), dec(a.expiry)].join("|");
}

export function randomNonce(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return BigInt(`0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`);
}

/**
 * The holder's session: a text signed in QoreX (`signArbitrary`), checked
 * against the holder's keys registered on chain, both layers.
 *   maat-v1|session|<chainId>|<pool>|<holder>|<nonce>|<expiry>
 */
import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import { evmToQor } from "@qorechain/sdk";

import type { Network } from "./config.ts";

export interface Session {
  text: string;
  /** The object QoreX's signArbitrary returned. */
  signature: unknown;
}

export function sessionText(chainId: number, pool: string, holder: string, nonce: bigint, expiry: bigint): string {
  for (const a of [pool, holder]) if (!/^0x[0-9a-fA-F]{40}$/.test(a)) throw new Error(`Not an address: ${a}`);
  return ["maat-v1", "session", String(chainId), pool.toLowerCase(), holder.toLowerCase(), nonce.toString(), expiry.toString()].join("|");
}

export class BadSession extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "BadSession";
  }
}

/** Returns the holder's 0x address if the session is valid for this pool and not expired. */
export async function checkSession(network: Network, pool: string, s: Session, nowUnix = Math.floor(Date.now() / 1000)): Promise<`0x${string}`> {
  const parts = s.text.split("|");
  if (parts.length !== 7 || parts[0] !== "maat-v1" || parts[1] !== "session") throw new BadSession("not a session text");
  const [, , chainId, sPool, holder, , expiry] = parts;
  if (chainId !== String(network.evmChainId) || sPool !== pool.toLowerCase()) throw new BadSession("another pool or chain");
  if (!/^0x[0-9a-f]{40}$/.test(holder) || !/^\d+$/.test(expiry)) throw new BadSession("malformed");
  if (Number(expiry) < nowUnix || Number(expiry) > nowUnix + 24 * 3600) throw new BadSession("expired");
  try {
    await verifyMessageWithChain({
      rest: network.rest,
      chainId: network.chainId,
      signer: evmToQor(holder),
      data: s.text,
      signature: s.signature as never,
      requirePq: true,
    });
  } catch (err) {
    throw new BadSession(`signature refused: ${(err as Error).message}`);
  }
  return holder as `0x${string}`;
}

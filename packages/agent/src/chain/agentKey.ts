/**
 * The agent's linked key: an ed25519 key made from a 32-byte seed. It can
 * only sign `MsgExecuteEVM` digests for the insurer's account, within the
 * spending rule the insurer set.
 */
import { ed25519 } from "@noble/curves/ed25519";

export interface AgentKey {
  publicKey: Uint8Array;
  sign(message: Uint8Array): Uint8Array;
}

export function agentKeyFromSeed(seedHex: string): AgentKey {
  const seed = Uint8Array.from(Buffer.from(seedHex.replace(/^0x/, ""), "hex"));
  if (seed.length !== 32) throw new Error("The agent key seed must be 32 bytes");
  return {
    publicKey: ed25519.getPublicKey(seed),
    sign: (message) => ed25519.sign(message, seed),
  };
}

export function newAgentKeySeed(): string {
  return Buffer.from(ed25519.utils.randomPrivateKey()).toString("hex");
}

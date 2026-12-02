/**
 * A `MsgExecuteEVM` from the insurer's account, signed by the linked agent
 * key over the chain's v2 digest (which binds the gas limit) with the key's
 * own nonce, and relayed by the agent account.
 */
import {
  evmAuthSignBytesV2,
  executeEvmMsg,
  fetchAuthNonce,
  resolveEvmAuthDigestVersion,
  type UnifiedAccount,
} from "@qorechain/sdk";
import type { IndexedTx } from "@cosmjs/stargate";

import type { Network } from "../config.ts";
import type { AgentKey } from "./agentKey.ts";
import { relay } from "./hybridRelay.ts";

export interface EvmCall {
  to: `0x${string}`;
  /** Wei, as a decimal string. */
  value: string;
  data: `0x${string}`;
  gasLimit: number;
}

function hexBytes(h: string): Uint8Array {
  return Uint8Array.from(Buffer.from(h.replace(/^0x/, ""), "hex"));
}

export async function buildExecute(network: Network, insurer: string, key: AgentKey, relayer: UnifiedAccount, call: EvmCall) {
  const version = await resolveEvmAuthDigestVersion({ rest: network.rest });
  if (version !== "v2") throw new Error(`The network verifies the ${version} digest; this agent signs v2 only.`);
  const { nonce, linked } = await fetchAuthNonce({ rest: network.rest, address: insurer, pubkey: key.publicKey });
  if (!linked) throw new Error("The agent key isn't linked to the insurer's account (or the link expired). Run the setup tool's link command.");
  const data = hexBytes(call.data);
  const digest = evmAuthSignBytesV2({
    chainId: network.chainId,
    account: insurer,
    pubkey: key.publicKey,
    to: call.to,
    value: call.value,
    data,
    nonce,
    gasLimit: call.gasLimit,
  });
  return {
    nonce,
    message: executeEvmMsg({
      relayer: relayer.cosmos,
      account: insurer,
      scheme: "ed25519",
      pubkey: key.publicKey,
      signature: key.sign(digest),
      to: call.to,
      value: call.value,
      data,
      gasLimit: call.gasLimit,
      nonce,
    }),
  };
}

/** Signs, relays and returns the delivered transaction (read its result with executionResult.ts). */
export async function executeAsAgent(
  network: Network,
  insurer: string,
  key: AgentKey,
  relayer: UnifiedAccount,
  call: EvmCall,
): Promise<{ tx: IndexedTx; nonce: bigint }> {
  const { message, nonce } = await buildExecute(network, insurer, key, relayer, call);
  // The relayer's own gas must cover the inner call's limit plus the hybrid signature.
  const tx = await relay(network, relayer, [message], { gas: call.gasLimit + 600_000 });
  return { tx, nonce };
}

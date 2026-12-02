/**
 * The agent account's native transactions: hybrid-signed (secp256k1 +
 * ML-DSA-87) once it has a post-quantum key, classical only for registering
 * that key. Returns the delivered transaction with its events, so callers can
 * read what actually happened.
 */
import { StargateClient, type IndexedTx } from "@cosmjs/stargate";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";

import type { Network } from "../config.ts";

type Messages = Parameters<EthNativeSigner["sign"]>[0]["messages"];

export async function accountSequence(network: Network, address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${network.rest}/cosmos/auth/v1beta1/accounts/${address}`);
  if (res.status === 404) throw new Error(`${address} has no QOR yet. Fund it first.`);
  if (!res.ok) throw new Error(`Account lookup failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

export async function relay(
  network: Network,
  account: UnifiedAccount,
  messages: Messages,
  opts: { mode?: "hybrid" | "classical"; gas?: number; memo?: string } = {},
): Promise<IndexedTx> {
  const gas = opts.gas ?? 800_000;
  // The chain's minimum is 0.1 uqor per gas unit; pay a little above it.
  const fee = { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * 0.125)) }], gas: String(gas) };
  const signer = new EthNativeSigner(account, { signMode: opts.mode ?? "hybrid", rest: network.rest });
  const client = await StargateClient.connect(network.rpc);
  try {
    const res = await signer.signAndBroadcast(client, {
      chainId: network.chainId,
      ...(await accountSequence(network, account.cosmos)),
      fee,
      messages,
      memo: opts.memo,
    });
    if (res.code !== 0) throw new Error(`The chain refused the transaction (code ${res.code}): ${res.rawLog ?? ""}`);
    for (let i = 0; i < 20; i++) {
      const tx = await client.getTx(res.transactionHash);
      if (tx) return tx;
      await new Promise((r) => setTimeout(r, 1500));
    }
    throw new Error(`Transaction ${res.transactionHash} was broadcast but not found yet.`);
  } finally {
    client.disconnect();
  }
}

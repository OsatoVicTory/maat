/**
 * What the agent does on chain: instant payouts through the linked key from
 * the insurer's account (capped by the chain), and its own calls from the
 * agent account inside the agent's pool-only window.
 */
import { deriveUnifiedAccount, type UnifiedAccount } from "@qorechain/sdk";
import { createWalletClient, defineChain, encodeFunctionData, http, parseEther, type Hex, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import type { AgentConfig } from "../config.ts";
import { agentKeyFromSeed } from "./agentKey.ts";
import { ensureWindow } from "./agentWindow.ts";
import { executeAsAgent } from "./execute.ts";
import { readOutcome, type Outcome } from "./executionResult.ts";
import { poolAbi } from "./poolAbi.ts";

export const PAY_GAS_LIMIT = 300_000;

export async function agentAccount(cfg: AgentConfig): Promise<UnifiedAccount> {
  return deriveUnifiedAccount(cfg.agentMnemonic, cfg.agentAccountIndex);
}

/** Pays an open claim instantly from the insurer's account; the result is read, not assumed. */
export async function payClaim(cfg: AgentConfig, claimId: bigint, amountQor: number, decisionHash: Hex): Promise<Outcome> {
  const data = encodeFunctionData({ abi: poolAbi, functionName: "payClaim", args: [claimId, decisionHash] });
  const { tx } = await executeAsAgent(cfg.network, cfg.insurer, agentKeyFromSeed(cfg.agentKeySeed), await agentAccount(cfg), {
    to: cfg.pool,
    value: parseEther(amountQor.toFixed(6)).toString(),
    data,
    gasLimit: PAY_GAS_LIMIT,
  });
  return readOutcome(tx);
}

/** A call from the agent account to the pool, simulated first, inside its window. */
export async function agentCall(cfg: AgentConfig, client: PublicClient, functionName: string, args: readonly unknown[]): Promise<Hex> {
  const agent = await agentAccount(cfg);
  await ensureWindow(cfg.network, agent, cfg.pool);
  const chain = defineChain({
    id: cfg.network.evmChainId,
    name: "QoreChain",
    nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
    rpcUrls: { default: { http: [cfg.network.evmRpc] } },
  });
  const wallet = createWalletClient({ chain, transport: http(cfg.network.evmRpc), account: privateKeyToAccount(agent.privateKey as Hex) });
  const { request } = await client.simulateContract({ address: cfg.pool, abi: poolAbi, functionName, args, account: wallet.account } as never);
  const hash = await wallet.writeContract(request as never);
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${functionName} failed on chain`);
  return hash;
}

export const requestReview = (cfg: AgentConfig, client: PublicClient, claimId: bigint, decisionHash: Hex) =>
  agentCall(cfg, client, "requestReview", [claimId, decisionHash]);

export const rejectClaim = (cfg: AgentConfig, client: PublicClient, claimId: bigint, decisionHash: Hex) =>
  agentCall(cfg, client, "rejectClaim", [claimId, decisionHash]);

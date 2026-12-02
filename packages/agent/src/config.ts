/**
 * The agent's settings, read from environment variables and validated once.
 * Secrets (the agent key seed, the agent account's mnemonic, the AI key) are
 * never logged.
 */

export interface Network {
  chainId: string;
  evmChainId: number;
  rest: string;
  rpc: string;
  evmRpc: string;
}

export const TESTNET: Network = {
  chainId: "qorechain-diana",
  evmChainId: 9800,
  rest: "https://api-testnet.qore.host",
  rpc: "https://rpc-testnet.qore.host",
  evmRpc: "https://evm-testnet.qore.host",
};

export interface AgentConfig {
  network: Network;
  /** 32-byte hex seed of the linked ed25519 agent key. */
  agentKeySeed: string;
  /** Mnemonic of the agent account, which relays and pays fees. */
  agentMnemonic: string;
  /** Account index within that mnemonic (default 0). */
  agentAccountIndex: number;
  /** The insurer's account (qor1…), whose money instant payouts move. */
  insurer: string;
  pool: `0x${string}`;
  aiEndpoint: string;
  aiKey: string;
  aiModel?: string;
}

function need(env: Record<string, string | undefined>, name: string): string {
  const v = env[name]?.trim();
  if (!v) throw new Error(`Missing setting ${name}`);
  return v;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AgentConfig {
  const agentKeySeed = need(env, "AGENT_KEY_SEED").replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(agentKeySeed)) throw new Error("AGENT_KEY_SEED must be 32 bytes of hex");
  const pool = need(env, "POOL_ADDRESS");
  if (!/^0x[0-9a-fA-F]{40}$/.test(pool)) throw new Error("POOL_ADDRESS must be a 0x address");
  const insurer = need(env, "INSURER_ADDRESS");
  if (!insurer.startsWith("qor1")) throw new Error("INSURER_ADDRESS must be the insurer's qor1 address");
  return {
    network: {
      ...TESTNET,
      rest: env.QORE_REST?.trim() || TESTNET.rest,
      rpc: env.QORE_RPC?.trim() || TESTNET.rpc,
      evmRpc: env.QORE_EVM_RPC?.trim() || TESTNET.evmRpc,
    },
    agentKeySeed,
    agentMnemonic: need(env, "AGENT_MNEMONIC"),
    agentAccountIndex: Number(env.AGENT_ACCOUNT_INDEX ?? "0"),
    insurer,
    pool: pool as `0x${string}`,
    aiEndpoint: need(env, "AI_ENDPOINT").replace(/\/+$/, ""),
    aiKey: need(env, "AI_KEY"),
    aiModel: env.AI_MODEL?.trim() || undefined,
  };
}

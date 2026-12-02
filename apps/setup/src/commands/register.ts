/** Registers the agent account's ML-DSA-87 key (with its proof of possession), once. */
import { TESTNET, relay } from "@maat/agent";
import { buildRegisterPqcKeyMsg, deriveUnifiedAccount, fetchPqcStatus, signProofOfPossession } from "@qorechain/sdk";

import { readSecrets } from "../secretsFile.ts";

export async function register(path: string, log = console.log): Promise<void> {
  const agent = await deriveUnifiedAccount(readSecrets(path).agentMnemonic, 0);
  if ((await fetchPqcStatus({ rest: TESTNET.rest, address: agent.cosmos })).registered) {
    log("The agent account's post-quantum key is already registered.");
    return;
  }
  const proofOfPossession = signProofOfPossession({ chainId: TESTNET.chainId, account: agent.cosmos, keypair: agent.pqc });
  const msg = buildRegisterPqcKeyMsg(agent.cosmos, { pqcKeypair: agent.pqc, proofOfPossession });
  const tx = await relay(TESTNET, agent, [msg], { mode: "classical" });
  log(`Registered the agent account's post-quantum key: ${tx.hash}`);
}

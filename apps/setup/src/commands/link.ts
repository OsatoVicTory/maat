/**
 * The insurer links the agent key to their account with the spending rule,
 * in one transaction signed with their own keys. The insurer's recovery
 * phrase is read from a hidden prompt and never saved. Before signing, it
 * prints the derived account and refuses unless its post-quantum key is the
 * one registered on chain.
 */
import { MAX_LINK_SECONDS, TESTNET, linkMessages, relay } from "@maat/agent";
import { deriveUnifiedAccount, fetchPqcStatus, isRegisteredPqcKey } from "@qorechain/sdk";

import { promptMnemonic } from "../mnemonicPrompt.ts";
import { readSecrets } from "../secretsFile.ts";

export interface LinkOptions {
  pool: `0x${string}`;
  perClaimQor: number;
  perDayQor: number;
  days: number;
  index: number;
}

export async function link(path: string, o: LinkOptions, log = console.log, mnemonic?: string): Promise<void> {
  const secrets = readSecrets(path);
  const insurer = await deriveUnifiedAccount(mnemonic ?? (await promptMnemonic("Insurer's recovery phrase (hidden): ")), o.index);
  log(`Insurer account: ${insurer.cosmos} (${insurer.evm})`);
  const status = await fetchPqcStatus({ rest: TESTNET.rest, address: insurer.cosmos });
  if (!status.registered || isRegisteredPqcKey(status, insurer.pqc.publicKey) === false) {
    throw new Error("This phrase doesn't give the post-quantum key registered for this account. Nothing was signed.");
  }
  const latest = (await (await fetch(`${TESTNET.rest}/cosmos/base/tendermint/v1beta1/blocks/latest`)).json()) as {
    block: { header: { time: string } };
  };
  const now = Math.floor(new Date(latest.block.header.time).getTime() / 1000);
  const seconds = Math.min(o.days * 86_400, MAX_LINK_SECONDS - 600);
  const msgs = linkMessages({
    chainId: TESTNET.chainId,
    insurer: insurer.cosmos,
    pool: o.pool,
    agentSeedHex: secrets.agentKeySeed,
    perClaimUqor: BigInt(Math.round(o.perClaimQor * 1e6)),
    perDayUqor: BigInt(Math.round(o.perDayQor * 1e6)),
    expiryUnix: now + seconds,
  });
  const tx = await relay(TESTNET, insurer, msgs);
  log(
    `Linked: ${tx.hash}. Caps ${o.perClaimQor} QOR per claim and ${o.perDayQor} QOR per UTC day, payClaim on ${o.pool} only, ` +
      `until ${new Date((now + seconds) * 1000).toISOString()}.`,
  );
}

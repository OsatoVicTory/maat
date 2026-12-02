/**
 * Writes the PolicyPool ABI, its address and deployment block into the web
 * app, and the ABI into the agent package.
 *   pnpm export:abi
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const dir = "ignition/deployments/chain-9800";
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const abi = read("artifacts/contracts/insurance/PolicyPool.sol/PolicyPool.json").abi;
const addressFile = `${dir}/deployed_addresses.json`;
const pool = existsSync(addressFile) ? (read(addressFile) as Record<string, string>)["MaatModule#PolicyPool"] : undefined;
if (!pool) throw new Error(`No PolicyPool address in ${addressFile}: deploy first (pnpm run deploy).`);
const block = /"blockNumber":(\d+)/.exec(readFileSync(`${dir}/journal.jsonl`, "utf8"))?.[1];
if (!block) throw new Error("No deployment block in the Ignition journal.");

const out = "../web/src/chain/generated";
mkdirSync(out, { recursive: true });
writeFileSync(
  `${out}/contracts.ts`,
  `// Written by apps/contracts/scripts/exportAbi.ts. Do not edit.\n` +
    `export const POOL_ADDRESS = "${pool}" as const;\n` +
    `/** The block the pool was deployed in; event reads start here. */\n` +
    `export const POOL_DEPLOY_BLOCK = ${block}n;\n` +
    `export const poolAbi = ${JSON.stringify(abi, null, 2)} as const;\n`,
);
// The agent package needs the same ABI; it doesn't import from the web app.
writeFileSync(
  "../../packages/agent/src/chain/poolAbi.ts",
  `// Written by apps/contracts/scripts/exportAbi.ts. Do not edit.
` + `export const poolAbi = ${JSON.stringify(abi, null, 2)} as const;
`,
);
console.log(`PolicyPool ${pool} written to ${out}/contracts.ts and the agent package`);

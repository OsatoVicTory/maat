/**
 * Calls the live post-quantum precompiles on the QoreChain testnet with plain
 * eth_call (no state override) and prints what they answer.
 *   pnpm check:precompiles [0xAccount]
 */
import { createPublicClient, http, parseAbi, type Address } from "viem";

const RPC = process.env.QORE_EVM_RPC ?? "https://evm-testnet.qore.host";
const PQC_VERIFY: Address = "0x0000000000000000000000000000000000000a01";
const PQC_KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";
const abi = parseAbi([
  "function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool)",
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);

const client = createPublicClient({ transport: http(RPC) });
const account = (process.argv[2] ?? "0x0000000000000000000000000000000000000001") as Address;

console.log("chain id:", await client.getChainId());
const [registered, algorithmId, pubkey, proven] = await client.readContract({
  address: PQC_KEY_STATUS,
  abi,
  functionName: "pqcKeyStatus",
  args: [account],
});
console.log(`pqcKeyStatus(${account}): registered=${registered} algorithm=${algorithmId} key=${(pubkey.length - 2) / 2} bytes possessionProven=${proven}`);
const valid = await client.readContract({
  address: PQC_VERIFY,
  abi,
  functionName: "pqcVerify",
  args: ["0x00", "0x00", "0x00"],
});
console.log("pqcVerify(malformed input):", valid);

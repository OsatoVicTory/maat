/**
 * Test helpers for the post-quantum precompiles on Hardhat's simulated network.
 *
 * The precompiles exist only on QoreChain, so tests install stand-ins at
 * 0x…0a01 and 0x…0a02 with hardhat_setCode. Signatures are real ML-DSA-87
 * signatures (@qorechain/pqc): the verify stand-in answers true only for an
 * input this helper has first checked with a real ML-DSA-87 verification.
 */
import { mldsa87 } from "@qorechain/pqc";
import hre from "hardhat";
import { bytesToHex, encodeAbiParameters, keccak256, toBytes, type Address, type Hex } from "viem";

export const PQC_VERIFY: Address = "0x0000000000000000000000000000000000000a01";
export const PQC_KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";
export const COSMOS_CHAIN_ID = "qorechain-diana";
export const ML_DSA_87 = 1;

type Connection = Awaited<ReturnType<typeof hre.network.create>>;

export interface PqKey {
  publicKey: Uint8Array;
  secretKey: Uint8Array;
}

/** A deterministic ML-DSA-87 key from a one-byte label. */
export function pqKey(label: number): PqKey {
  return mldsa87.keygen(new Uint8Array(32).fill(label));
}

/** What QoreX signs for `text`. */
export function signedBytes(text: string): Uint8Array {
  return toBytes(`qorechain-msg-v1|${COSMOS_CHAIN_ID}|${text}`);
}

export async function installPrecompiles(conn: Connection) {
  const verify = await hre.artifacts.readArtifact("VerifyDouble");
  const status = await hre.artifacts.readArtifact("KeyStatusDouble");
  await conn.provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY, verify.deployedBytecode] });
  await conn.provider.request({ method: "hardhat_setCode", params: [PQC_KEY_STATUS, status.deployedBytecode] });
  const verifier = await conn.viem.getContractAt("VerifyDouble", PQC_VERIFY);
  const keyStatus = await conn.viem.getContractAt("KeyStatusDouble", PQC_KEY_STATUS);

  /** Registers `key` for `account` (possession proven unless told otherwise). */
  async function register(account: Address, key: PqKey, opts: { proven?: boolean; algorithmId?: number } = {}) {
    await keyStatus.write.setStatus([
      account,
      true,
      opts.algorithmId ?? ML_DSA_87,
      bytesToHex(key.publicKey),
      opts.proven ?? true,
    ]);
  }

  /** Signs `text` as QoreX would, and approves the input only if ML-DSA-87 accepts it. */
  async function sign(key: PqKey, text: string): Promise<Hex> {
    const message = signedBytes(text);
    const signature = mldsa87.sign(key.secretKey, message);
    if (!mldsa87.verify(key.publicKey, message, signature)) throw new Error("ML-DSA-87 rejected its own signature");
    await approve(key.publicKey, signature, message);
    return bytesToHex(signature);
  }

  /** Approves an input for the verify stand-in after a real ML-DSA-87 check. */
  async function approve(publicKey: Uint8Array, signature: Uint8Array, message: Uint8Array) {
    if (!mldsa87.verify(publicKey, message, signature)) return;
    const digest = keccak256(
      encodeAbiParameters(
        [{ type: "bytes" }, { type: "bytes" }, { type: "bytes" }],
        [bytesToHex(publicKey), bytesToHex(signature), bytesToHex(message)],
      ),
    );
    await verifier.write.approve([digest]);
  }

  /** Removes a precompile, as on a network where it is not active. */
  async function deactivate(address: Address) {
    await conn.provider.request({ method: "hardhat_setCode", params: [address, "0x"] });
  }

  return { verifier, keyStatus, register, sign, approve, deactivate };
}

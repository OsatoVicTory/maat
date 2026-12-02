/** Builds and signs the insurer's approval and pause texts in QoreX. */
import { connectNative, signText } from "../../qorex/signer";
import { EVM_CHAIN_ID, approveText, pauseText, randomNonce } from "../../qorex/texts";

/** Signed instructions stay valid for 10 minutes; the pool allows at most an hour. */
export const SIGNATURE_LIFETIME_SECONDS = 600n;

export async function signApproval(pool: string, claimId: bigint, amount: bigint, holder: string, chainTime: bigint) {
  const nonce = randomNonce();
  const expiry = chainTime + SIGNATURE_LIFETIME_SECONDS;
  const signer = await connectNative();
  const signature = await signText(signer, approveText({ chainId: EVM_CHAIN_ID, pool, claimId, amount, holder, nonce, expiry }));
  return { claimId: claimId.toString(), amountWei: amount.toString(), nonce: nonce.toString(), expiry: expiry.toString(), signature };
}

export async function signPause(pool: string, paused: boolean, chainTime: bigint) {
  const nonce = randomNonce();
  const expiry = chainTime + SIGNATURE_LIFETIME_SECONDS;
  const signer = await connectNative();
  const signature = await signText(signer, pauseText({ chainId: EVM_CHAIN_ID, pool, paused, nonce, expiry }));
  return { paused, nonce: nonce.toString(), expiry: expiry.toString(), signature };
}

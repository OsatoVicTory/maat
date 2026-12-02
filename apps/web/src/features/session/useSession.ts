/**
 * The signed session the API routes check: the connected account signs a
 * short text in QoreX, valid for an hour. Kept in memory only.
 */
import { useCallback, useState } from "react";
import { usePublicClient, useWalletClient } from "wagmi";

import { POOL_ADDRESS } from "../../chain/generated/contracts";
import { connectNative, signForServer } from "../../qorex/signer";
import { EVM_CHAIN_ID, randomNonce, sessionText } from "../../qorex/texts";

export interface Session {
  text: string;
  signature: unknown;
  expiry: bigint;
}

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? `The service answered HTTP ${res.status}.`);
  return data;
}

export function useSession() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  const [session, setSession] = useState<Session | null>(null);

  const get = useCallback(async (): Promise<Session> => {
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (session && session.expiry > now + 60n) return session;
    if (!publicClient || !walletClient) throw new ApiError("Connect QoreX first.");
    const signer = await connectNative();
    const expiry = (await publicClient.getBlock()).timestamp + 3600n;
    const text = sessionText({ chainId: EVM_CHAIN_ID, pool: POOL_ADDRESS, holder: walletClient.account.address, nonce: randomNonce(), expiry });
    const s = { text, signature: await signForServer(signer, text), expiry };
    setSession(s);
    return { text: s.text, signature: s.signature, expiry };
  }, [session, publicClient, walletClient]);

  return { session, getSession: get };
}

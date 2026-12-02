import { useEffect, useState } from "react";
import { formatEther } from "viem";
import { useAccount, usePublicClient } from "wagmi";

import { useWrite } from "../../app/Layout";
import { POOL_ADDRESS, poolAbi } from "../../chain/generated/contracts";
import { Notice } from "../../ui/Notice";
import { refusalMessage } from "../../ui/refusals";

interface Product {
  id: bigint;
  premium: bigint;
  maxPayout: bigint;
  waitSeconds: bigint;
  claimsPerPeriod: number;
  periodSeconds: bigint;
  active: boolean;
}

export function BuyPolicy() {
  const publicClient = usePublicClient();
  const { address } = useAccount();
  const write = useWrite();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [policies, setPolicies] = useState<bigint[]>([]);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!publicClient) return;
    (async () => {
      const n = (await publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: "productCount" })) as bigint;
      const list: Product[] = [];
      for (let id = 1n; id <= n; id++) {
        const p = (await publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: "getProduct", args: [id] })) as Omit<Product, "id">;
        list.push({ id, ...p });
      }
      setProducts(list.filter((p) => p.active));
      if (address) setPolicies([...((await publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName: "policiesOf", args: [address] })) as bigint[])]);
    })().catch(() => setProducts([]));
  }, [publicClient, address, tick]);

  async function buy(p: Product) {
    setBusy(true);
    setMsg(null);
    try {
      const hash = await write("buyPolicy", [p.id], p.premium);
      setMsg({ kind: "success", text: `You're covered after the waiting period (transaction ${hash}).` });
      setTick((t) => t + 1);
    } catch (err) {
      setMsg({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>Phone damage cover</h1>
      {products === null && <p className="muted">Loading products…</p>}
      {products?.length === 0 && <p className="muted">No product is on sale.</p>}
      {products?.map((p) => (
        <article className="card" key={p.id.toString()}>
          <strong>Accidental damage, up to {formatEther(p.maxPayout)} QOR per claim</strong>
          <p className="muted">
            Premium {formatEther(p.premium)} QOR · cover starts {Number(p.waitSeconds) < 3600 ? `${Number(p.waitSeconds) / 60} minutes` : `${Number(p.waitSeconds) / 86400} days`} after
            buying · {p.claimsPerPeriod} claim every {Number(p.periodSeconds) / 86400} days
          </p>
          <button disabled={busy || !address} onClick={() => void buy(p)}>
            Buy with QoreX
          </button>
        </article>
      ))}
      {policies.length > 0 && <Notice>Your policies: {policies.map((p) => `#${p}`).join(", ")}</Notice>}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </section>
  );
}

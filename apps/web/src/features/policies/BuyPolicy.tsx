import { ArrowRight, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatEther } from "viem";
import { useAccount, usePublicClient } from "wagmi";

import { useWrite } from "../../app/Layout";
import { POOL_ADDRESS, poolAbi } from "../../chain/generated/contracts";
import { AddressFull } from "../../ui/AddressFull";
import { Hash } from "../../ui/Hash";
import { fmtQor } from "../../ui/LimitMeter";
import { Notice } from "../../ui/Notice";
import { StatusPill } from "../../ui/StatusPill";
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

interface OwnPolicy {
  id: bigint;
  coverStarts: number;
}

const qor = (wei: bigint) => fmtQor(Number(formatEther(wei)));

export function waitText(seconds: number): string {
  return seconds < 3600 ? `${Math.round(seconds / 60)} minutes` : `${Math.round(seconds / 86400)} days`;
}

/** "1:58" until a time, or null once it has passed. */
export function countdown(untilUnix: number, nowMs = Date.now()): string | null {
  const left = Math.ceil(untilUnix - nowMs / 1000);
  if (left <= 0) return null;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function BuyPolicy() {
  const publicClient = usePublicClient();
  const { address } = useAccount();
  const write = useWrite();
  const now = useNow();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [insurer, setInsurer] = useState<string | null>(null);
  const [policies, setPolicies] = useState<OwnPolicy[]>([]);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string; tx?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!publicClient) return;
    (async () => {
      const read = (functionName: string, args: readonly unknown[] = []) =>
        publicClient.readContract({ address: POOL_ADDRESS, abi: poolAbi, functionName, args } as never) as Promise<unknown>;
      const n = (await read("productCount")) as bigint;
      const list: Product[] = [];
      for (let id = 1n; id <= n; id++) list.push({ id, ...((await read("getProduct", [id])) as Omit<Product, "id">) });
      setProducts(list.filter((p) => p.active));
      setInsurer((await read("insurer")) as string);
      if (address) {
        const ids = [...((await read("policiesOf", [address])) as bigint[])];
        setPolicies(await Promise.all(ids.map(async (id) => ({ id, coverStarts: Number((await read("coverStarts", [id])) as bigint) }))));
      } else setPolicies([]);
    })().catch(() => setProducts([]));
  }, [publicClient, address, tick]);

  async function buy(p: Product) {
    setBusy(true);
    setMsg(null);
    try {
      const hash = await write("buyPolicy", [p.id], p.premium);
      setMsg({ kind: "success", text: "You're covered after the waiting period.", tx: hash });
      setTick((t) => t + 1);
    } catch (err) {
      setMsg({ kind: "error", text: refusalMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shell py-10 sm:py-14">
      <p className="eyebrow-accent m-0">[ Cover ]</p>
      <h1 className="title-page m-0 mt-2">Choose your cover</h1>
      <p className="mt-3 max-w-2xl text-[17px] leading-7 text-muted">Everything a policy pays, and when, before you buy. Nothing is hidden in the small print.</p>

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          {products === null && <div className="skeleton h-96" aria-label="Loading products" />}
          {products?.length === 0 && <Notice>No cover is on sale right now.</Notice>}
          {products?.map((p) => (
            <article className="card" key={p.id.toString()}>
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink px-5 py-5 sm:px-7">
                <div>
                  <p className="eyebrow m-0">Product #{p.id.toString()}</p>
                  <h2 className="title-card m-0 mt-1 text-[1.6rem]">Phone damage cover</h2>
                </div>
                <span className="border border-ink px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">Demo product</span>
              </header>
              <div className="px-5 py-6 sm:px-7">
                <p className="m-0 font-serif text-[3rem] font-black leading-none num">
                  {qor(p.premium)} <span className="text-[1.25rem] font-bold">QOR once</span>
                </p>
                <ul className="m-0 mt-6 list-none space-y-2.5 p-0 text-[16px]">
                  {[
                    `Pays up to ${qor(p.maxPayout)} QOR per claim, instantly when the checks pass`,
                    `${p.claimsPerPeriod} claim every ${Math.round(Number(p.periodSeconds) / 86400)} days`,
                    `Cover starts ${waitText(Number(p.waitSeconds))} after you buy`,
                    "Larger or unclear claims go to the insurer",
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2.5">
                      <Check aria-hidden size={18} className="mt-0.5 shrink-0 text-paid" strokeWidth={2.5} />
                      {t}
                    </li>
                  ))}
                </ul>
                {insurer && (
                  <p className="mt-6 mb-0 text-[14px]">
                    <span className="eyebrow block">Insurer</span>
                    <AddressFull address={insurer} />
                  </p>
                )}
                <p className="mt-5 mb-0 border-l-2 border-crimson pl-3 text-[14px] leading-6 text-muted">
                  QoreX will ask you to send {qor(p.premium)} QOR plus a small network fee.
                </p>
                <button className="btn-primary mt-5 w-full sm:w-auto" disabled={busy || !address} onClick={() => void buy(p)}>
                  {busy ? "Waiting for QoreX…" : address ? `Buy policy · ${qor(p.premium)} QOR` : "Connect QoreX to buy"}
                </button>
              </div>
            </article>
          ))}
          {msg && (
            <Notice kind={msg.kind}>
              {msg.text}
              {msg.tx && (
                <span className="mt-1 block text-ink">
                  Transaction <Hash value={msg.tx} label="Transaction" />
                </span>
              )}
            </Notice>
          )}
        </div>

        <aside aria-labelledby="yours">
          <h2 id="yours" className="title-section m-0 text-[1.5rem] sm:text-[1.75rem]">
            Your policies
          </h2>
          <div className="ruler mt-3" aria-hidden />
          {!address && <p className="mt-4 text-muted">Connect QoreX to see your policies.</p>}
          {address && policies.length === 0 && <p className="mt-4 text-muted">No policies yet.</p>}
          <ul className="m-0 mt-4 list-none space-y-3 p-0">
            {policies.map((p) => {
              const left = countdown(p.coverStarts, now);
              return (
                <li key={p.id.toString()} className="card flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                  <div>
                    <p className="m-0 font-semibold">Policy #{p.id.toString()} · Phone damage cover</p>
                    <p className="m-0 mt-1">{left ? <StatusPill status="waiting" label={`Cover starts in ${left}`} /> : <StatusPill status="paid" label="Covered" />}</p>
                  </div>
                  {left ? (
                    <button className="btn-secondary" disabled>
                      Cover starts in {left}
                    </button>
                  ) : (
                    <Link to={`/claim?policy=${p.id}`} className="btn-primary no-underline">
                      File a claim <ArrowRight aria-hidden size={14} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}

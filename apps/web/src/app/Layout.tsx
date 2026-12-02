import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Menu, Scale, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAccount, usePublicClient, useWalletClient } from "wagmi";
import { qorechain } from "@qorechain/evm";

import { POOL_ADDRESS, poolAbi } from "../chain/generated/contracts";
import { usePool } from "../chain/usePool";
import { AddressFull } from "../ui/AddressFull";
import { Notice } from "../ui/Notice";

/** Simulates, sends and waits for a pool call; refusals arrive before the wallet opens. */
export function useWrite() {
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();
  return async (functionName: string, args: readonly unknown[], value?: bigint): Promise<`0x${string}`> => {
    if (!publicClient || !walletClient) throw new Error("Connect QoreX first.");
    const { request } = await publicClient.simulateContract({
      address: POOL_ADDRESS,
      abi: poolAbi,
      functionName,
      args,
      value,
      account: walletClient.account,
    } as never);
    const hash = await walletClient.writeContract(request as never);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error("The transaction failed.");
    return hash;
  };
}

const NAV = [
  { to: "/cover", label: "Cover" },
  { to: "/claim", label: "File a claim" },
  { to: "/dashboard", label: "Dashboard" },
  { to: "/insurer", label: "Insurer" },
];

function NetworkNotice() {
  const { isConnected, chainId } = useAccount();
  if (!isConnected || chainId === undefined || chainId !== qorechain.id) return null;
  return (
    <div className="shell pt-4">
      <Notice kind="error">You're on a different network. Switch QoreX to QoreChain testnet to use Maat.</Notice>
    </div>
  );
}

function PausedNotice() {
  const pool = usePool();
  if (!pool.data?.paused) return null;
  return (
    <div className="shell pt-4">
      <Notice kind="review">The insurer has paused payouts. You can still look around.</Notice>
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      <header className="top sticky top-0 z-30 border-b border-ink/15 bg-paper">
        <div className="shell flex h-16 items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 text-ink no-underline" aria-label="Maat, home">
            <Scale aria-hidden size={22} strokeWidth={1.75} />
            <span className="font-serif text-[1.65rem] font-black leading-none tracking-[-0.02em]">Maat</span>
            <span className="border border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] sm:hidden">Testnet</span>
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  `font-mono text-[11px] font-bold uppercase tracking-[0.16em] no-underline py-1 border-b-2 ${isActive ? "border-crimson text-ink" : "border-transparent text-ink hover:text-crimson-text"}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden border border-ink px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] sm:inline-block">
              Testnet · demo money
            </span>
            <div className="hidden sm:block">
              <ConnectButton chainStatus="icon" showBalance={false} accountStatus="address" label="Connect QoreX" />
            </div>
            <div className="sm:hidden">
              <ConnectButton chainStatus="none" showBalance={false} accountStatus="avatar" label="Connect" />
            </div>
            <button
              type="button"
              className="inline-flex size-10 items-center justify-center border border-ink/20 lg:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X aria-hidden size={20} /> : <Menu aria-hidden size={20} />}
            </button>
          </div>
        </div>
        <div className="double-rule" aria-hidden />
        {open && (
          <nav id="mobile-nav" aria-label="Main" className="border-b border-ink/15 bg-paper lg:hidden">
            <ul className="shell m-0 list-none py-2">
              {NAV.map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} className="block border-b border-ink/10 py-3 font-mono text-[13px] font-bold uppercase tracking-[0.16em] text-ink no-underline">
                    {n.label}
                  </NavLink>
                </li>
              ))}
              <li className="py-3">
                <span className="border border-ink px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">Testnet · demo money</span>
              </li>
            </ul>
          </nav>
        )}
      </header>
      <NetworkNotice />
      <PausedNotice />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="bg-ink text-paper">
        <div className="double-rule" aria-hidden />
        <div className="shell grid gap-8 py-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="m-0 font-serif text-[2.5rem] font-black leading-none">Maat</p>
            <p className="mt-3 max-w-sm text-[14px] leading-6 text-paper/80">
              An AI claims agent that can't overspend: small clear claims are paid at once, inside limits QoreChain enforces; the rest go to
              the insurer.
            </p>
          </div>
          <div className="space-y-4 md:col-span-7">
            <div>
              <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-paper/70">Pool contract</p>
              <span className="text-paper [&_button]:text-paper/70 [&_button:hover]:text-paper">
                <AddressFull address={POOL_ADDRESS} />
              </span>
            </div>
            <p className="m-0 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-paper/70">
              Network · QoreChain testnet (qorechain-diana) · EVM chain 9800
            </p>
            <p className="m-0 border-l-2 border-crimson pl-3 text-[14px] leading-6 text-paper/85">
              Testnet only: QOR here is demo money with no value. Figures on these pages are read live from the pool contract and the chain;
              "Phone damage cover" is this app's label for the demo product.
            </p>
            <p className="m-0 pt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-paper/70">MIT licence · credits in the README</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { NavLink, Outlet } from "react-router-dom";
import { usePublicClient, useWalletClient } from "wagmi";

import { POOL_ADDRESS, poolAbi } from "../chain/generated/contracts";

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

export function Layout() {
  return (
    <>
      <header className="top">
        <strong>Maat</strong>
        <nav>
          <NavLink to="/" end>
            Cover
          </NavLink>
          <NavLink to="/claim">Claim</NavLink>
          <NavLink to="/insurer">Insurer</NavLink>
          <NavLink to="/dashboard">Dashboard</NavLink>
        </nav>
        <ConnectButton chainStatus="icon" showBalance={false} />
      </header>
      <main>
        <p className="muted">
          QoreChain testnet. An AI agent assesses phone-damage claims and pays small ones at once, inside limits the chain enforces;
          larger payouts need the insurer's post-quantum signature.
        </p>
        <Outlet />
      </main>
    </>
  );
}

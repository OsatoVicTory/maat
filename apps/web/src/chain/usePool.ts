import { useQuery } from "@tanstack/react-query";
import { usePublicClient } from "wagmi";
import { qorechainTestnet } from "@qorechain/evm";

import { readPool } from "./pool";

/** The pool's public state on testnet, refreshed every 20 s; needs no wallet. */
export function usePool() {
  const client = usePublicClient({ chainId: qorechainTestnet.id });
  return useQuery({
    queryKey: ["pool"],
    queryFn: () => readPool(client!),
    enabled: !!client,
    refetchInterval: 20_000,
    staleTime: 10_000,
    retry: 1,
  });
}

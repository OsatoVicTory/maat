import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys PolicyPool for an insurer and the agent account that relays the
 * claim agent's decisions. The constructor pins the insurer's registered,
 * possession-proven ML-DSA-87 key. The deployer needs a registered key and a
 * live EVM authorisation window first (pnpm window register, then open).
 */
export default buildModule("MaatModule", (m) => {
  const insurer = m.getParameter<string>("insurer");
  const agentAccount = m.getParameter<string>("agentAccount");
  const pool = m.contract("PolicyPool", [insurer, agentAccount]);
  return { pool };
});

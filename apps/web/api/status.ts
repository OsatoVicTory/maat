import { status } from "@maat/agent/routes";

/** Vercel Function: the agent's caps, link expiry, window and the reserve. */
export default {
  fetch() {
    return status();
  },
};

import { instruct } from "@maat/agent/routes";

/** Vercel Function: see packages/agent/src/routes.ts. */
export default {
  fetch(request: Request) {
    return instruct(request);
  },
};

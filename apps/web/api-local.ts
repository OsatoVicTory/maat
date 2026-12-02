/**
 * Serves the API routes on this machine (port 8787) for local runs; the Vite
 * dev server forwards /api here. On Vercel the files in api/ serve them.
 *   pnpm --filter web api        (settings from the environment, e.g. tsx --env-file=.env.agent)
 */
import { createServer } from "node:http";

import * as routes from "@maat/agent/routes";

const PORT = Number(process.env.API_PORT ?? "8787");
const handlers: Record<string, (r: Request) => Promise<Response>> = {
  upload: routes.upload,
  claim: routes.claim,
  chat: routes.chat,
  approve: routes.approve,
  instruct: routes.instruct,
  photo: routes.photo,
  status: () => routes.status(),
};

createServer(async (req, res) => {
  const name = /^\/api\/([a-z]+)\/?(\?.*)?$/.exec(req.url ?? "")?.[1];
  const handler = name ? handlers[name] : undefined;
  if (!handler) {
    res.writeHead(404).end();
    return;
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const request = new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, "127.0.0.1", () => console.log(`API routes on http://127.0.0.1:${PORT}/api`));

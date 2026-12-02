// Bundles the API routes' agent code into one ES module (dist/routes.js) for Vercel Functions. Every dependency is
// inlined: the function runtime can't load TypeScript from a workspace package, and some dependencies ship only as
// ES modules, which its CommonJS loader can't require().
import { build } from "esbuild";

await build({
  entryPoints: ["src/routes.ts"],
  outfile: "dist/routes.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  external: ["bufferutil", "utf-8-validate"],
  banner: { js: "import { createRequire as __maatCreateRequire } from 'node:module'; const require = __maatCreateRequire(import.meta.url);" },
  logLevel: "warning",
});

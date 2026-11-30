// Bundles the API and the worker into dist/ (workspace TypeScript packages are bundled in).
import { build } from "esbuild";

await build({
  entryPoints: ["src/server.ts", "src/worker.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  packages: "bundle",
  external: ["postgres", "hono", "@hono/node-server", "jose", "zod"],
  banner: { js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);" },
  logLevel: "info",
});

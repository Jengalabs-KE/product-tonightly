/**
 * Local screen check for the purge drill: one process on port 5188 serving
 *   /__api/*      B09's API (apps/api) on the test database,
 *   everything    the web app (apps/web, Next dev mode).
 * It never touches the shared `postgres` database: DATABASE_URL must name a tonightly_b27* one.
 *
 *   cd apps/web   # so `next` and `tsx` resolve
 *   TONIGHTLY_ENV=local DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b27 \
 *   TONIGHTLY_API_URL=http://127.0.0.1:5188/__api NEXT_PUBLIC_API_URL=http://127.0.0.1:5188/__api \
 *     ./node_modules/.bin/tsx ../../services/vendor-import/screens/harness.mts
 */
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const PORT = 5188;
const HOST = "127.0.0.1";
const root = new URL("../../../", import.meta.url);
const webDir = fileURLToPath(new URL("apps/web/", root));
const db = process.env.DATABASE_URL ?? "";
if (!/\/tonightly_b27[a-z0-9_]*(\?|$)/.test(db)) throw new Error("DATABASE_URL must name a tonightly_b27* test database.");
if (process.env.TONIGHTLY_ENV !== "local") throw new Error("Set TONIGHTLY_ENV=local.");
process.env.API_PORT = String(PORT);

type AnyFn = (...a: unknown[]) => unknown;
const apiSrc = (p: string) => import(new URL(`apps/api/src/${p}`, root).href) as Promise<Record<string, AnyFn>>;
const [{ buildApp }, { loadConfig }, { runtimeDeps }] = await Promise.all([apiSrc("app.ts"), apiSrc("config.ts"), apiSrc("runtime.ts")]);
const config = loadConfig!();
const deps = runtimeDeps!(config, "api");
const api = buildApp!(deps, { corsOrigins: [`http://${HOST}:${PORT}`] }) as { fetch: (r: Request, e?: unknown) => Promise<Response> };

const next = createRequire(webDir + "package.json")("next") as (o: object) => {
  prepare: () => Promise<void>;
  getRequestHandler: () => (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void>;
};
const web = next({ dev: true, dir: webDir, hostname: HOST, port: PORT });
await web.prepare();
const handle = web.getRequestHandler();

async function toApi(req: http.IncomingMessage, res: http.ServerResponse, path: string) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const parts: Buffer[] = [];
  for await (const c of req) parts.push(c as Buffer);
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : new Uint8Array(Buffer.concat(parts));
  const r = await api.fetch(new Request(`http://${HOST}:${PORT}${path}`, { method: req.method, headers, body }), { incoming: req, outgoing: res });
  res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
  res.end(Buffer.from(await r.arrayBuffer()));
}

http
  .createServer((req, res) => {
    const url = req.url ?? "/";
    if (url.startsWith("/__api/")) return void toApi(req, res, url.slice("/__api".length)).catch((e) => { res.statusCode = 500; res.end(String(e)); });
    return void handle(req, res);
  })
  .listen(PORT, HOST, () => console.log(`harness on http://${HOST}:${PORT} (pid ${process.pid})`));

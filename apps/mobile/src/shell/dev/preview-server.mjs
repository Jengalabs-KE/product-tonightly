/**
 * Developer preview on ONE port (5181): the app's web build plus the real API (apps/api) running
 * in this process against its own database, so sign-in and onboarding work end to end in a browser.
 *
 *   TEST_DB_NAME=tonightly_mobile_test bash apps/api/scripts/test-db.sh      # once (about 10 s)
 *   pnpm --filter @tonightly/mobile build:web                                   # writes apps/mobile/dist
 *   pnpm --filter @tonightly/mobile preview                                     # http://127.0.0.1:5181
 *
 * Never point it at the shared `postgres` database: other sessions' data lives there.
 * Dev-only routes: GET /__dev/last-code?phone=+254000... (the mock SMS code), GET /__dev/events.
 * Sign-in codes only go to the fake range +254 000 ... (mock SMS).
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "../../../../api/src/app.ts";
import { loadConfig } from "../../../../api/src/config.ts";
import { connect } from "../../../../api/src/lib/db.ts";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, jsonLogger } from "../../../../api/src/lib/providers.ts";
import { makeDeps } from "../../../../api/src/deps.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PREVIEW_PORT ?? 5181);
const DB = process.env.PREVIEW_DB ?? "tonightly_mobile_test";
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../dist"));

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!/^[a-z_][a-z0-9_]{2,40}$/.test(DB) || DB === "postgres") throw new Error("PREVIEW_DB must be a private database, never postgres");

const config = loadConfig({ TONIGHTLY_ENV: "local", API_PORT: String(PORT), DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`, TRUST_PROXY: "1" });
const sms = new MockSmsProvider();
const db = connect(config.databaseUrl, { max: 5 });
const deps = makeDeps({ config, db, sms, idTokens: JoseIdTokenVerifier.fromConfig(config), storage: new MemoryStorage(), log: jsonLogger("preview-api") });
const api = buildApp(deps);
const events = [];

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };

async function body(req) {
  const parts = [];
  for await (const p of req) parts.push(p);
  return Buffer.concat(parts);
}

function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (url.pathname === "/__dev/last-code") return json(res, 200, { code: sms.lastCode(url.searchParams.get("phone") ?? "") ?? null });
    if (url.pathname === "/__dev/events") return json(res, 200, { events });
    if (url.pathname === "/api/v1/events" && req.method === "POST") {
      // B09 has not added POST /v1/events yet; the preview keeps the batch so track() can be checked.
      const b = JSON.parse((await body(req)).toString("utf8") || "{}");
      const list = Array.isArray(b.events) ? b.events : [];
      events.push(...list);
      return json(res, 200, { accepted: list.length, duplicates: 0, rejected: 0, reasons: {} });
    }
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      headers.set("x-forwarded-for", "127.0.0.1");
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const r = await api.fetch(new Request(`http://api.local${url.pathname.slice(4) || "/"}${url.search}`, { method: req.method, headers, body: hasBody ? await body(req) : undefined }));
      const out = Buffer.from(await r.arrayBuffer());
      const h = {};
      r.headers.forEach((v, k) => (h[k] = v));
      res.writeHead(r.status, h);
      return res.end(out);
    }
    // Static files from the web build; anything else is the single-page app.
    let file = normalize(join(DIST, decodeURIComponent(url.pathname)));
    if (file !== DIST && !file.startsWith(DIST + sep)) return json(res, 400, { error: "bad path" });
    const s = await stat(file).catch(() => null);
    if (!s || s.isDirectory()) file = join(DIST, "index.html");
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  } catch (e) {
    json(res, 500, { error: e instanceof Error ? e.message : "error" });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`preview on http://127.0.0.1:${PORT} (pid ${process.pid}, database ${DB}, build ${DIST})`));
const stop = () => server.close(() => void db.close().then(() => process.exit(0)));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

/**
 * B13 developer preview on ONE port (5181): the app's web build plus the real API (apps/api) in
 * this process, against B13's own database, with the routes the hub screens call that the API has
 * not mounted yet:
 *   - B30's Takes routes (mountTakes, as B30's README says),
 *   - B25's ranking as GET /feeds/:feed and GET /search (the query names the app proposes, see
 *     src/features/explore/hub/routes.ts),
 *   - GET /places/:placeId/menu (proposed by B13).
 * These dev routes exist only here, so screenshots show the screens with real feeds; the app falls
 * back to the contracts routes when they are missing.
 *
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/explore/dev/build-db.mts   # once
 *   pnpm --filter @tonightly/mobile build:web
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/explore/dev/hub-preview.mjs
 *
 * HUB_PREVIEW_BASIC=1 leaves the dev routes out (to check the fallbacks).
 * Never point it at the shared `postgres` database.
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "../../../../../api/src/app.ts";
import { loadConfig } from "../../../../../api/src/config.ts";
import { connect } from "../../../../../api/src/lib/db.ts";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, jsonLogger } from "../../../../../api/src/lib/providers.ts";
import { makeDeps } from "../../../../../api/src/deps.ts";
import { verifyAccessToken } from "../../../../../api/src/modules/auth/tokens.ts";
import { mountTakes } from "../../../../../api/src/modules/takes/index.ts";
import { createRanking, HashingEmbedder } from "../../../../../../packages/ranking/src/index.ts";

const pg = createRequire(new URL("../../../../../../packages/ranking/package.json", import.meta.url))("pg");
const here = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PREVIEW_PORT ?? 5181);
const DB = process.env.HUB_DB ?? "tonightly_mobile_hub";
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../../dist"));
const BASIC = process.env.HUB_PREVIEW_BASIC === "1";

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!/^tonightly_mobile_[a-z0-9_]{2,30}$/.test(DB)) throw new Error("HUB_DB must be tonightly_mobile_<name>, never postgres");

const url = `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`;
const config = loadConfig({ TONIGHTLY_ENV: "local", API_PORT: String(PORT), DATABASE_URL: url, TRUST_PROXY: "1" });
const sms = new MockSmsProvider();
const db = connect(config.databaseUrl, { max: 5 });
const deps = makeDeps({ config, db, sms, idTokens: JoseIdTokenVerifier.fromConfig(config), storage: new MemoryStorage(), log: jsonLogger("hub-preview") });
const api = buildApp(deps);

// Ranking reads schema `ranking`, granted to service_role only.
const pool = new pg.Pool({ connectionString: url, max: 4, application_name: "b13-hub-preview" });
pool.on("connect", (c) => void c.query("set role service_role"));
const ranking = createRanking({ db: pool, embedder: new HashingEmbedder() });

async function viewer(c) {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (!m) return null;
  const claims = await verifyAccessToken(config, m[1]);
  return claims?.sub ?? null;
}
const num = (v) => (v === undefined || v === "" ? undefined : Number(v));
const list = (v) => (v ? v.split(",").filter(Boolean) : undefined);
const fail = (c, e) => c.json({ error: { code: "internal", message: e instanceof Error ? e.message : "error" } }, 500);

if (!BASIC) {
  mountTakes(api, deps);
  api.get("/feeds/:feed", async (c) => {
    try {
      const q = c.req.query();
      const r = await ranking.feed(await viewer(c), c.req.param("feed"), {
        lat: num(q.lat), lng: num(q.lng), page: num(q.page), pageSize: num(q.pageSize), planId: q.planId || undefined,
        includeWeekend: q.includeWeekend === "true", occasion: q.occasion || undefined, collectionId: q.collectionId || undefined,
      });
      return c.json(r);
    } catch (e) {
      return fail(c, e);
    }
  });
  api.get("/search", async (c) => {
    try {
      const q = c.req.query();
      const r = await ranking.search(await viewer(c), {
        q: q.q || undefined, lat: num(q.lat), lng: num(q.lng), kinds: list(q.kinds), offset: num(q.offset), limit: num(q.limit),
        filters: {
          categories: list(q.categories), openNow: q.openNow === "true" || undefined, maxPriceMinor: num(q.maxPriceMinor),
          diets: list(q.diets), allergenFree: list(q.allergenFree), bookable: q.bookable === "true" || undefined, minRating: num(q.minRating),
        },
      });
      return c.json(r);
    } catch (e) {
      return fail(c, e);
    }
  });
  api.get("/places/:placeId/menu", async (c) => {
    try {
      const { rows } = await pool.query(
        `select m.source, m.fetched_at, m.confirmed_by_venue_at,
                coalesce(json_agg(json_build_object('id', i.id, 'name', i.name, 'section', i.section, 'priceMinor', i.price_minor,
                  'currency', i.currency, 'dietLabels', i.diet_labels, 'allergens', i.allergens, 'mayContain', i.may_contain,
                  'allergensConfirmed', i.allergens_confirmed) order by i.section nulls last, i.name) filter (where i.id is not null), '[]') as items
           from public.menus m left join public.menu_items i on i.menu_id = m.id
          where m.place_id = $1 group by m.id order by m.fetched_at desc limit 1`,
        [c.req.param("placeId")],
      );
      const m = rows[0];
      return c.json({ menu: m ? { source: m.source, fetchedAt: m.fetched_at, confirmedByVenueAt: m.confirmed_by_venue_at, items: m.items } : null });
    } catch (e) {
      return fail(c, e);
    }
  });
}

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
    const u = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (u.pathname === "/__dev/last-code") return json(res, 200, { code: sms.lastCode(u.searchParams.get("phone") ?? "") ?? null });
    if (u.pathname === "/__dev/events") return json(res, 200, { events });
    if (u.pathname === "/api/v1/events" && req.method === "POST") {
      const b = JSON.parse((await body(req)).toString("utf8") || "{}");
      const got = Array.isArray(b.events) ? b.events : [];
      events.push(...got);
      return json(res, 200, { accepted: got.length, duplicates: 0, rejected: 0, reasons: {} });
    }
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      headers.set("x-forwarded-for", "127.0.0.1");
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const r = await api.fetch(new Request(`http://api.local${u.pathname.slice(4) || "/"}${u.search}`, { method: req.method, headers, body: hasBody ? await body(req) : undefined }));
      const out = Buffer.from(await r.arrayBuffer());
      const h = {};
      r.headers.forEach((v, k) => (h[k] = v));
      res.writeHead(r.status, h);
      return res.end(out);
    }
    let file = normalize(join(DIST, decodeURIComponent(u.pathname)));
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

server.listen(PORT, "127.0.0.1", () => console.log(`hub preview on http://127.0.0.1:${PORT} (pid ${process.pid}, database ${DB}, ${BASIC ? "basic routes only" : "with dev feed, search, Takes and menu routes"})`));
const stop = () => server.close(() => void Promise.all([db.close(), pool.end()]).then(() => process.exit(0)));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

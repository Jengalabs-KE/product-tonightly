/**
 * LOCAL TEST HARNESS for the venue page: one process on one port (5184) that serves
 *   /__api/*          B09's API with B22's WhatsApp routes and B30's Takes routes mounted
 *                     (app.ts does not mount them yet; requests in the README),
 *   /__sim/whatsapp   a made-up venue's WhatsApp message, signed with the local test secret and
 *                     sent through the real webhook (local only: it refuses any other TONIGHTLY_ENV),
 *   everything else   the Next app (built first, or dev with HARNESS_DEV=1),
 * and runs the WhatsApp worker in the same process, so a "CLAIM <code>" verifies the claim.
 *
 * It never touches the shared `postgres` database: DATABASE_URL must name another database.
 *
 *   cd apps/web
 *   WEB_TEST_DB=tonightly_b20 ./node_modules/.bin/tsx src/consumer/e2e/setup/build-db.ts   # places, events
 *   NEXT_PUBLIC_API_URL=http://127.0.0.1:5184/__api npx next build                           # once
 *   DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b20 VENUE_MOCK=1 \
 *     ./node_modules/.bin/tsx "app/(venue)/_e2e/harness.ts" > /tmp/venue-harness.log 2>&1 &
 */
import { randomUUID } from "node:crypto";
import http from "node:http";
import { fileURLToPath } from "node:url";
import next from "next";
// The API is loaded by path at run time so the web app's type check never follows it into apps/api
// (which has its own type check). Everything below is local test tooling.
type AnyFn = (...a: never[]) => unknown;
type Hono = { fetch: (req: Request, env?: unknown) => Promise<Response> };
const apiSrc = (p: string) => import(new URL(`../../../../api/src/${p}`, import.meta.url).href) as Promise<Record<string, AnyFn & (new (...a: never[]) => unknown)>>;
const [{ buildApp }, { loadConfig }, { runtimeDeps }, { Worker }, { mountTakes }, { loadWhatsappConfig }, { mountWhatsapp }, { startWhatsappWorker, whatsappJobHandlers }, { InboundBuilder }, { WhatsappRuntime }] = await Promise.all([
  apiSrc("app.ts"), apiSrc("config.ts"), apiSrc("runtime.ts"), apiSrc("worker/worker.ts"), apiSrc("modules/takes/index.ts"),
  apiSrc("modules/whatsapp/config.ts"), apiSrc("modules/whatsapp/index.ts"), apiSrc("modules/whatsapp/jobs.ts"), apiSrc("modules/whatsapp/lib.ts"), apiSrc("modules/whatsapp/runtime.ts"),
]);

const PORT = 5184;
const HOST = "127.0.0.1";
const VENUE_NUMBER_ID = "100000000000009";

if (!process.env.TONIGHTLY_ENV) throw new Error("Set TONIGHTLY_ENV=local (or test) explicitly.");
process.env.API_PORT = String(PORT);
process.env.WA_VENUE_PHONE_NUMBER_ID ??= VENUE_NUMBER_ID;
process.env.WA_VENUE_DISPLAY_NUMBER ??= "15550100099";
// Required settings, no defaults: made-up values for this local test harness only.
process.env.WA_PHONE_HASH_PEPPER ??= "test-only-pepper-0123456789abcdef-0123456789";
process.env.WA_CONTACT_VAULT_KEY ??= "0123456789abcdef".repeat(4);
const db = process.env.DATABASE_URL ?? "";
if (!db || /\/postgres(\?|$)/.test(db)) throw new Error("Set DATABASE_URL to your own test database, never the shared postgres one.");
if (process.env.TONIGHTLY_ENV !== "local" && process.env.TONIGHTLY_ENV !== "test") throw new Error("The harness is for local and test runs only.");

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped by design: see the import note above */
const call = (f: AnyFn, ...a: unknown[]): any => (f as unknown as (...x: unknown[]) => unknown)(...a);
const make = (C: unknown, ...a: unknown[]): any => new (C as new (...x: unknown[]) => unknown)(...a);
const config = call(loadConfig!);
const deps = call(runtimeDeps!, config, "api");
const api: Hono = call(buildApp!, deps, { corsOrigins: [`http://${HOST}:${PORT}`] });
const wa = call(loadWhatsappConfig!, config);
call(mountWhatsapp!, api, deps, wa);
call(mountTakes!, api, deps);

// The WhatsApp worker, in this process.
const waDeps = call(runtimeDeps!, config, "whatsapp-worker");
const rt = make(WhatsappRuntime, waDeps, wa);
const stopWa: () => Promise<void> = call(startWhatsappWorker!, waDeps, rt, make(Worker, waDeps, call(whatsappJobHandlers!, rt), {}));
if (wa.liveTransport || process.env.WA_APP_SECRET) throw new Error("The harness signs made-up WhatsApp messages with the local test secret only: unset WA_APP_SECRET and live transport.");
const inbound = make(InboundBuilder, { appSecret: wa.gateway.appSecret, phoneNumberId: wa.gateway.phoneNumberId, displayNumber: wa.gateway.displayNumber, businessAccountId: wa.gateway.businessAccountId, idPrefix: `H${randomUUID().slice(0, 8)}` });
/* eslint-enable @typescript-eslint/no-explicit-any */

const webDir = fileURLToPath(new URL("../../..", import.meta.url));
const dev = process.env.HARNESS_DEV === "1";
const web = next({ dev, dir: webDir, hostname: HOST, port: PORT });

async function body(req: http.IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = [];
  for await (const c of req) parts.push(c as Buffer);
  return Buffer.concat(parts);
}

async function toApi(req: http.IncomingMessage, res: http.ServerResponse, path: string) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const b = req.method === "GET" || req.method === "HEAD" ? undefined : new Uint8Array(await body(req));
  const r = await api.fetch(new Request(`http://${HOST}:${PORT}${path}`, { method: req.method, headers, body: b }), { incoming: req, outgoing: res });
  res.writeHead(r.status, Object.fromEntries(r.headers.entries()));
  res.end(Buffer.from(await r.arrayBuffer()));
}

async function simulate(req: http.IncomingMessage, res: http.ServerResponse) {
  const { from, text, venueLine } = JSON.parse((await body(req)).toString("utf8")) as { from: string; text: string; venueLine?: boolean };
  if (!/^\d{9,15}$/.test(from) || typeof text !== "string") {
    res.writeHead(400).end("from: digits only; text: string");
    return;
  }
  inbound.useNumber(venueLine === false ? wa.gateway.phoneNumberId : (wa.gateway.venuePhoneNumberId ?? wa.gateway.phoneNumberId));
  const m: { raw: string; signature: string } = inbound.text(from, text, new Date());
  const r = await api.fetch(new Request(`http://${HOST}:${PORT}/webhooks/whatsapp`, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": m.signature }, body: m.raw }), { incoming: req, outgoing: res });
  res.writeHead(r.status, { "content-type": "application/json" }).end(JSON.stringify({ delivered: r.status === 200 }));
}

await web.prepare();
const handle = web.getRequestHandler();
const server = http.createServer((req, res) => {
  const url = req.url ?? "/";
  const run = url.startsWith("/__api/") ? toApi(req, res, url.slice("/__api".length)) : url === "/__sim/whatsapp" && req.method === "POST" ? simulate(req, res) : handle(req, res);
  Promise.resolve(run).catch((e: unknown) => {
    console.error("harness", e);
    if (!res.headersSent) res.writeHead(500).end("harness error");
  });
});
server.listen(PORT, HOST, () => console.log(JSON.stringify({ msg: "venue harness listening", port: PORT, dev, pid: process.pid })));

function shutdown() {
  server.close();
  void stopWa()
    .catch(() => undefined)
    .finally(() => Promise.all([deps.db.close(), waDeps.db.close()]).finally(() => process.exit(0)));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

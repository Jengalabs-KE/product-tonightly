/**
 * Before and after shots for pdes03 (the phone frame): cold open on a slow network, Today and Plans scrolled to the
 * bottom (the floating tab bar), not found, offline and the error screen, at 393 by 852 and 320 by 640, light and dark.
 * JPEG, 2x (786 or 640 pixels wide). Saved as <SHOTS_OUT>/<name>-<width>-<light|dark>.jpg.
 *
 * Like shots-pui01.mjs it needs no database, key or account: one process serves the web build on ONE port (5180 to
 * 5189, default 5186) and answers /api from the in-memory fakes the screen tests use (made-up people and places only).
 * It stops its own server when done and touches no other process.
 *
 *   pnpm --filter @tonightly/fixtures build
 *   pnpm --filter @tonightly/mobile build:web
 *   SHOTS_OUT=../../docs/design/fix-2026-12-04/pdes03/after node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/shots-pdes03.mjs
 *
 * The error screen is reached by making one drawing call fail once in the page (nothing in the app is changed).
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import Module from "node:module";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const FIXTURES = resolve(here, "../../../../../packages/fixtures/dist/src/index.js");
if (!(await stat(FIXTURES).catch(() => null))) throw new Error("packages/fixtures is not built. Run: pnpm --filter @tonightly/fixtures build");
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === "@tonightly/fixtures" ? FIXTURES : resolveFilename.call(this, request, ...rest);
};
const load = Module.createRequire(import.meta.url);
const { hubFake } = load("../../features/explore/__tests__/hubFake.ts");
const { b17World } = load("../../features/me/__tests__/b17Fake.ts");

const PORT = Number(process.env.PREVIEW_PORT ?? 5186);
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../dist"));
const OUT = resolve(process.env.SHOTS_OUT ?? join(here, "../../../../../.shots/pdes03"));
const BASE = `http://127.0.0.1:${PORT}`;
const SIZES = [{ width: 393, height: 852 }, { width: 320, height: 640 }];

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!(await stat(join(DIST, "index.html")).catch(() => null))) throw new Error(`No web build at ${DIST}. Run: pnpm --filter @tonightly/mobile build:web`);

function makeApi() {
  const hub = hubFake({ newAccount: false });
  const rest = b17World().wrap(hub.fetch);
  const fetchFake = (url, init) => (new URL(url).pathname === "/plans" && (init?.method ?? "GET") === "GET" ? hub.fetch(url, init) : rest(url, init));
  return { hub, fetch: fetchFake };
}
let api = makeApi();

async function savedSession() {
  const post = (path, body) => api.fetch(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": "shots-pdes03" }, body: JSON.stringify(body) });
  await post("/auth/otp/start", { phone: api.hub.phone, deviceId: "shots-pdes03" });
  const s = await (await post("/auth/otp/verify", { phone: api.hub.phone, code: "123456", deviceId: "shots-pdes03", platform: "web" })).json();
  return JSON.stringify({ refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user });
}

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
    const u = new URL(req.url ?? "/", BASE);
    if (u.pathname === "/api/v1/events" && req.method === "POST") {
      const b = JSON.parse((await body(req)).toString("utf8") || "{}");
      return json(res, 200, { accepted: Array.isArray(b.events) ? b.events.length : 0, duplicates: 0, rejected: 0, reasons: {} });
    }
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const text = hasBody ? (await body(req)).toString("utf8") : "";
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers[k] = v;
      const r = await api.fetch(`http://api.test${u.pathname.slice(4) || "/"}${u.search}`, { method: req.method, headers, body: text || undefined });
      res.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let file = normalize(join(DIST, decodeURIComponent(u.pathname)));
    if (file !== DIST && !file.startsWith(DIST + sep)) return json(res, 400, { error: "bad path" });
    const s = await stat(file).catch(() => null);
    if (!s || s.isDirectory()) file = join(DIST, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch (e) {
    json(res, 500, { error: e instanceof Error ? e.message : "error" });
  }
});

const settle = async (page, ms = 900) => {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.waitForTimeout(ms);
};

/** Scrolls every scrolling box on the page to its end (the screens' own ScrollViews, not the window). */
async function scrollToBottom(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll("*")) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4) el.scrollTop = el.scrollHeight;
    }
    window.scrollTo(0, document.body.scrollHeight);
  });
  await page.waitForTimeout(500);
}

async function context(browser, size, scheme) {
  api = makeApi();
  const session = await savedSession();
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  await ctx.addInitScript((saved) => {
    if (!localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", saved);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
  }, session);
  return ctx;
}

async function run(browser, size, scheme) {
  const tag = `${size.width}-${scheme}`;
  const done = [];
  const missed = [];
  const shot = async (page, name) => {
    await page.screenshot({ path: join(OUT, `${name}-${tag}.jpg`), type: "jpeg", quality: 82 });
    done.push(name);
  };

  // Cold open on a slow network: the first paint, before the app's script has run.
  {
    const ctx = await context(browser, size, scheme);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: 50 * 1024, uploadThroughput: 20 * 1024 });
    await page.goto(BASE + "/", { waitUntil: "commit" });
    await page.waitForTimeout(700);
    await shot(page, "cold-open");
    await ctx.close();
  }

  const ctx = await context(browser, size, scheme);
  const page = await ctx.newPage();
  await page.goto(BASE + "/");
  await page.getByTestId("tonight").first().waitFor({ timeout: 30000 });
  const bar = page.getByRole("tablist", { name: "Main" });
  await settle(page);
  await scrollToBottom(page);
  await shot(page, "today-bottom");

  await bar.getByRole("tab", { name: "Plans", exact: true }).click();
  await page.getByTestId("plans").first().waitFor({ timeout: 15000 });
  await settle(page);
  await shot(page, "plans-top");
  await scrollToBottom(page);
  await shot(page, "plans-bottom");

  // Offline: the phone loses its connection while on Plans.
  await ctx.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.waitForTimeout(1200);
  if (await page.getByTestId("offline-banner").count()) await shot(page, "offline");
  else missed.push("offline (the bar did not show)");
  await ctx.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(600);

  // Not found.
  await page.goto(BASE + "/no-such-page");
  await page.getByTestId("not-found").first().waitFor({ timeout: 15000 }).catch(() => undefined);
  await settle(page, 600);
  if (await page.getByTestId("not-found").count()) await shot(page, "not-found");
  else missed.push("not-found (screen did not show)");

  // Error screen: the next list drawn fails once, inside a screen, and the error boundary takes over.
  await page.goto(BASE + "/plans");
  await page.getByTestId("plans").first().waitFor({ timeout: 15000 }).catch(() => undefined);
  await settle(page, 600);
  await page.evaluate(() => {
    const map = Array.prototype.map;
    let armed = true;
    Array.prototype.map = function (...a) {
      if (armed && new Error().stack?.includes("renderWithHooks")) {
        armed = false;
        Array.prototype.map = map;
        throw new Error("shot: a screen that fails to draw");
      }
      return map.apply(this, a);
    };
  });
  await page.getByRole("tablist", { name: "Main" }).getByRole("tab", { name: "Today", exact: true }).click().catch(() => undefined);
  await page.waitForTimeout(1200);
  if (await page.getByTestId("error-boundary").count()) await shot(page, "error");
  else missed.push("error (the boundary did not show)");

  await ctx.close();
  return { tag, done, missed };
}

mkdirSync(OUT, { recursive: true });
await new Promise((ok, fail) => {
  server.once("error", fail);
  server.listen(PORT, "127.0.0.1", ok);
});
console.log(`preview on ${BASE} (pid ${process.pid}, fixtures only, build ${DIST})`);
let failed = false;
try {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    for (const size of SIZES) {
      for (const scheme of ["light", "dark"]) {
        const r = await run(browser, size, scheme);
        console.log(`${r.tag}: ${r.done.join(", ")}${r.missed.length ? `; missed: ${r.missed.join(", ")}` : ""}`);
      }
    }
    console.log(`shots in ${OUT}`);
  } finally {
    await browser.close();
  }
} catch (e) {
  failed = true;
  console.error(e instanceof Error ? e.stack : e);
} finally {
  await new Promise((done) => server.close(done));
}
process.exit(failed ? 1 : 0);

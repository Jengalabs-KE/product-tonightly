/**
 * Screenshots for UI plan row pui01: the five tab roots (Today, Explore, Plans, Activity, Me) inside
 * the new shell, in light and dark, on a 390 by 844 phone. Saved as
 * .shots/pui01/<today|explore|plans|activity|me>-<light|dark>.png at the repo root.
 *
 * It needs no database, no key and no account. This one process serves the app's web build on ONE
 * port (5187) and answers /api from the in-memory fakes the screen tests use (the made-up Nairobi
 * of packages/fixtures), then drives playwright-core's Chromium through the tabs. It stops its own
 * server when it is done and touches no other process.
 *
 *   pnpm --filter @tonightly/fixtures build                                                     # once: the made-up Nairobi
 *   pnpm --filter @tonightly/mobile build:web                                                   # writes apps/mobile/dist
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/shots-pui01.mjs      # from apps/mobile
 *
 * Run it from apps/mobile (tsx reads that folder's tsconfig for the "@/" paths the fakes use), or from
 * the repo root as: pnpm --filter @tonightly/mobile exec node --import ../api/node_modules/tsx/dist/esm/index.mjs src/shell/dev/shots-pui01.mjs
 *
 * Settings: PREVIEW_PORT (5180 to 5189, default 5187), PREVIEW_DIST (the web build), SHOTS_OUT (the
 * folder to write), CHROMIUM_PATH (a Chromium to use when playwright-core has not downloaded its own).
 * It also measures every tab in the bar and fails if one is under 44 by 44 points. The Tilly bar on
 * Today is measured at 390, 360 and 320 wide: the run fails if the field or its text button is under
 * 44 high, the mic is under 44 by 44, or the line takes more than one line. It also saves
 * today-360-<light|dark>.png, Today on a 360 wide phone.
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import Module from "node:module";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

// The test fakes are TypeScript in a package without "type": "module", so tsx loads them with
// require(); packages/fixtures only names an "import" entry. Point that one name at its built file.
const FIXTURES = resolve(here, "../../../../../packages/fixtures/dist/src/index.js");
if (!(await stat(FIXTURES).catch(() => null))) throw new Error("packages/fixtures is not built. Run: pnpm --filter @tonightly/fixtures build");
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === "@tonightly/fixtures" ? FIXTURES : resolveFilename.call(this, request, ...rest);
};
const load = Module.createRequire(import.meta.url);
const { hubFake } = load("../../features/explore/__tests__/hubFake.ts");
const { b17World } = load("../../features/me/__tests__/b17Fake.ts");

const PORT = Number(process.env.PREVIEW_PORT ?? 5187);
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../dist"));
const OUT = resolve(process.env.SHOTS_OUT ?? join(here, "../../../../../.shots/pui01"));
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 390, height: 844 };
/** The Tilly bar is measured again at these widths (360: the usual Android phone; 320: the narrowest). */
const NARROW_WIDTHS = [360, 320];

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!(await stat(join(DIST, "index.html")).catch(() => null))) {
  throw new Error(`No web build at ${DIST}. Run: pnpm --filter @tonightly/mobile build:web`);
}

/** The bar's label, the route it opens, the testID of that route's root screen, and the file name. */
const TABS = [
  { label: "Today", route: "/tonight", root: "tonight", file: "today" },
  { label: "Explore", route: "/explore", root: "explore", file: "explore" },
  { label: "Plans", route: "/plans", root: "plans", file: "plans" },
  { label: "Activity", route: "/activity", root: "activity", file: "activity" },
  { label: "Me", route: "/me", root: "me", file: "me" },
];

/**
 * A fresh made-up world per run: Me's and Activity's routes first, then the hub's (feeds, places,
 * plans), then sign-in. The plan list comes from the hub, so Today and Plans show a plan in progress.
 */
function makeApi() {
  const hub = hubFake({ newAccount: false });
  const rest = b17World().wrap(hub.fetch);
  const fetchFake = (url, init) => (new URL(url).pathname === "/plans" && (init?.method ?? "GET") === "GET" ? hub.fetch(url, init) : rest(url, init));
  return { hub, fetch: fetchFake };
}
let api = makeApi();

/** Signs in on the fake API, as the app would, and returns what the app keeps on the phone. */
async function savedSession() {
  const post = (path, body) => api.fetch(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": "shots-pui01" }, body: JSON.stringify(body) });
  await post("/auth/otp/start", { phone: api.hub.phone, deviceId: "shots-pui01" });
  const s = await (await post("/auth/otp/verify", { phone: api.hub.phone, code: "123456", deviceId: "shots-pui01", platform: "web" })).json();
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
      // track() batches: accepted and dropped, so the app stays quiet.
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
    // Static files from the web build; anything else is the single-page app.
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

async function run(browser, scheme) {
  api = makeApi();
  const session = await savedSession();
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  // What the phone holds after a sign-in. Written once, so a later reload keeps the app's own (rotated) copy.
  await ctx.addInitScript((saved) => {
    if (!localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", saved);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
  }, session);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|status of 40[0-9]/.test(m.text()) && errors.push(m.text()));

  await page.goto(BASE + "/");
  await page.getByTestId("tonight").first().waitFor({ timeout: 30000 });
  // Old screens have tab rows of their own (Plans / Crews), so every tab is looked up inside the bottom bar.
  const bar = page.getByRole("tablist", { name: "Main" });
  await bar.waitFor();

  const sizes = [];
  for (const t of TABS) {
    const tab = bar.getByRole("tab", { name: t.label, exact: true });
    await tab.click();
    await page.getByTestId(t.root).first().waitFor({ timeout: 15000 });
    await page.waitForURL((url) => url.pathname === t.route, { timeout: 15000 });
    // Feeds and lists load after the screen is up; fonts settle with them.
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.waitForTimeout(900);
    if ((await tab.getAttribute("aria-selected")) !== "true") throw new Error(`${scheme}: the ${t.label} tab is not marked as chosen`);
    if (await page.getByTestId("error-boundary").count()) throw new Error(`${scheme}: ${t.label} crashed (the error screen is up)`);
    const box = await tab.boundingBox();
    sizes.push(`${t.label} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (box.width < 44 || box.height < 44) throw new Error(`${scheme}: the ${t.label} tab is ${box.width} by ${box.height}, under 44 by 44`);
    await page.screenshot({ path: join(OUT, `${t.file}-${scheme}.png`) });
  }
  const labels = await bar.getByRole("tab").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  // The Tilly bar on Today (the kit draws it): measured, and the run fails if it is too small.
  await bar.getByRole("tab", { name: "Today", exact: true }).click();
  const today = page.getByTestId("tonight").first();
  await today.waitFor();
  const tilly = `at ${VIEWPORT.width} wide: ${await tillySizes(page, today, scheme, VIEWPORT.width)}`;
  // The same bar on narrower phones (360 is the usual Android width): still 44 by 44, still one line.
  const narrow = [];
  for (const width of NARROW_WIDTHS) {
    await page.setViewportSize({ width, height: VIEWPORT.height });
    await page.waitForTimeout(300);
    narrow.push(`at ${width} wide: ${await tillySizes(page, today, scheme, width)}`);
    if (width === 360) await page.screenshot({ path: join(OUT, `today-360-${scheme}.png`) });
  }
  await ctx.close();
  return { scheme, labels, sizes, tilly: [tilly, ...narrow].join("; "), errors: [...new Set(errors)] };
}

/**
 * Measures the Tilly bar on Today and throws if it breaks the 44 by 44 rule or the line wraps:
 * the field and its text button at least 44 high, the mic at least 44 by 44, the line one line high
 * and inside the field.
 */
async function tillySizes(page, today, scheme, width) {
  const textButton = today.getByRole("button", { name: /^Ask Tilly/ });
  const mic = today.getByRole("button", { name: "Ask by voice", exact: true });
  const t = await textButton.boundingBox();
  const m = await mic.boundingBox();
  if (!t) throw new Error(`${scheme} ${width}: the Tilly bar is not drawn`);
  if (!m) throw new Error(`${scheme} ${width}: the Tilly bar's mic is not drawn`);
  // The field is the box around both buttons; the line is the text inside the first.
  const f = await textButton.evaluate((el) => {
    const r = el.parentElement.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const line = await textButton.evaluate((el) => {
    const text = el.querySelector('[dir="auto"]');
    const r = text.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, right: r.right, height: r.height, lineHeight: parseFloat(getComputedStyle(text).lineHeight), cut: text.scrollWidth > text.clientWidth };
  });
  const wh = (b) => `${Math.round(b.width)}x${Math.round(b.height)}`;
  const where = `${scheme} ${width}`;
  if (f.height < 44) throw new Error(`${where}: the Tilly field is ${f.height} high, under 44`);
  if (t.height < 44) throw new Error(`${where}: the Tilly bar's text button is ${t.height} high, under 44`);
  if (m.width < 44 || m.height < 44) throw new Error(`${where}: the mic is ${m.width} by ${m.height}, under 44 by 44`);
  if (line.height > line.lineHeight + 1) throw new Error(`${where}: the Tilly line is ${line.height} high, more than one line of ${line.lineHeight}`);
  if (line.top < f.y || line.bottom > f.y + f.height) throw new Error(`${where}: the Tilly line runs outside the field (top and bottom)`);
  if (line.right > m.x + 0.5) throw new Error(`${where}: the Tilly line runs under the mic`);
  if (m.x + m.width > f.x + f.width + 0.5) throw new Error(`${where}: the mic runs outside the field`);
  return `field ${wh(f)}, text button ${wh(t)}, mic ${wh(m)}, line ${Math.round(line.height)} high${line.cut ? " (shortened with …)" : ""}`;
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
    for (const scheme of ["light", "dark"]) {
      const r = await run(browser, scheme);
      console.log(`${r.scheme}: tabs ${r.labels.join(", ")}; sizes ${r.sizes.join(", ")}; ${r.tilly}; ${r.errors.length ? `page errors:\n  ${r.errors.join("\n  ")}` : "no page errors"}`);
    }
    console.log(`shots in ${OUT}`);
  } finally {
    await browser.close();
  }
} catch (e) {
  failed = true;
  console.error(e instanceof Error ? e.stack : e);
} finally {
  // Only the server this script started.
  await new Promise((done) => server.close(done));
}
process.exit(failed ? 1 : 0);

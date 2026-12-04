/**
 * Screenshots for UI plan row pui16: the crew page with "Ideas for this crew" in four states (normal, loading, empty,
 * couldn't load), in light and dark, on a 390 by 844 phone. Saved as .shots/pui16/crew-<state>-<light|dark>.png at the
 * repo root.
 *
 * It needs no database, no key and no account. One process serves the app's web build on ONE port (default 5187) and
 * answers /api from the in-memory fakes the screen tests use (the made-up Nairobi of packages/fixtures), then drives
 * playwright-core's Chromium. The ideas are the made-up ones in ../fixture.ts: the web address picks the state
 * (?ideas=slow, ?ideas=empty, ?ideas=error). It stops its own server when it is done and touches no other process.
 *
 *   pnpm --filter @tonightly/fixtures build                                                     # once
 *   (cd apps/mobile && EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_CREW_IDEAS=fixture EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist)
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/suggest/crew/dev/shots-pui16.mjs   # from apps/mobile
 *
 * Settings: PREVIEW_PORT (5180 to 5189), PREVIEW_DIST (the web build), SHOTS_OUT (the folder to write),
 * CHROMIUM_PATH (a Chromium to use when playwright-core has not downloaded its own).
 * It also measures the Tilly button (44 by 44 at least, inside the screen) and fails if a personal word is on the page.
 */
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import Module from "node:module";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

// The test fakes are TypeScript in a package without "type": "module", so tsx loads them with require();
// packages/fixtures only names an "import" entry. Point that one name at its built file.
const FIXTURES = resolve(here, "../../../../../../../packages/fixtures/dist/src/index.js");
if (!(await stat(FIXTURES).catch(() => null))) throw new Error("packages/fixtures is not built. Run: pnpm --filter @tonightly/fixtures build");
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === "@tonightly/fixtures" ? FIXTURES : resolveFilename.call(this, request, ...rest);
};
const load = Module.createRequire(import.meta.url);
const { fakePlanApi, CREW_ID } = load("../../../plan/__tests__/fakePlanApi.ts");

const PORT = Number(process.env.PREVIEW_PORT ?? 5187);
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../../../dist"));
const OUT = resolve(process.env.SHOTS_OUT ?? join(here, "../../../../../../../.shots/pui16"));
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 390, height: 844 };

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!(await stat(join(DIST, "index.html")).catch(() => null))) {
  throw new Error(`No web build at ${DIST}. Run: (cd apps/mobile && EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_CREW_IDEAS=fixture EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist)`);
}

/** The states: the file name, the web address's query, and what to wait for before the shot. */
const STATES = [
  { file: "normal", query: "", wait: { id: "crew-ideas", text: "Lantern House" } },
  { file: "loading", query: "?ideas=slow", wait: { id: "crew-ideas-loading" } },
  { file: "empty", query: "?ideas=empty", wait: { id: "crew-ideas-empty" } },
  { file: "error", query: "?ideas=error", wait: { id: "crew-ideas-error" } },
];

/** Words that must never be on a plan screen: a person's name from the crew, a limit, or a left-out count. */
const NEVER = /allerg|diet|halal|vegan|nut-free|gluten|left out|wanjiru|otieno/i;

let api = null;

async function signIn() {
  const post = (path, body) => api.fetch(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": "shots-pui16" }, body: JSON.stringify(body) });
  await post("/auth/otp/start", { phone: api.auth.phone, deviceId: "shots-pui16" });
  const s = await (await post("/auth/otp/verify", { phone: api.auth.phone, code: "123456", deviceId: "shots-pui16", platform: "web" })).json();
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

async function shoot(browser, scheme, state) {
  api = fakePlanApi();
  const saved = await signIn();
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", s);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
  }, saved);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|status of 40[0-9]|Failed to load resource/.test(m.text()) && errors.push(m.text()));
  try {
    await page.goto(`${BASE}/crew/${CREW_ID}${state.query}`);
    await page.getByTestId("crew-page").waitFor({ timeout: 30000 });
    await page.getByTestId(state.wait.id).waitFor({ timeout: 20000 });
    if (state.wait.text) await page.getByText(state.wait.text).first().waitFor({ timeout: 20000 });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    const button = page.getByRole("button", { name: "Ask Tilly" });
    await button.first().waitFor({ timeout: 15000 });
    const b = await button.first().boundingBox();
    if (!b || b.width < 44 || b.height < 44) throw new Error(`${scheme} ${state.file}: the Tilly button is ${b?.width} by ${b?.height}, under 44 by 44`);
    if (b.x < 0 || b.y < 0 || b.x + b.width > VIEWPORT.width || b.y + b.height > VIEWPORT.height) throw new Error(`${scheme} ${state.file}: the Tilly button is outside the screen`);
    const shelf = (await page.getByTestId("crew-ideas").textContent()) ?? "";
    const bad = shelf.match(NEVER);
    if (bad) throw new Error(`${scheme} ${state.file}: the ideas show "${bad[0]}"`);
    if (await page.getByTestId("error-boundary").count()) throw new Error(`${scheme} ${state.file}: the error screen is up`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `crew-${state.file}-${scheme}.png`) });
    return `${scheme} ${state.file}: button ${Math.round(b.width)}x${Math.round(b.height)}; ideas "${shelf.slice(0, 90)}"; ${errors.length ? `page errors: ${[...new Set(errors)].join(" | ")}` : "no page errors"}`;
  } finally {
    await ctx.close();
  }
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
    for (const scheme of ["light", "dark"]) for (const state of STATES) console.log(await shoot(browser, scheme, state));
    console.log(`shots in ${OUT}`);
  } finally {
    await browser.close();
  }
} catch (e) {
  failed = true;
  console.error(e instanceof Error ? e.message : e);
} finally {
  await new Promise((done) => server.close(() => done()));
}
process.exit(failed ? 1 : 0);

/**
 * Screenshots for UI plan row pui11: links and posters in the Tilly sheet, in light and dark, on a 390 by 844 phone.
 * Saved as .shots/pui11/<state>-<light|dark>.png at the repo root:
 *   web-reading, web-read, social, refused-private, refused-login, poster-check, poster-check-send, poster-cant-read.
 *
 * It needs no database, no key and no account. One process serves the app's web build on ONE port (default 5188)
 * and answers /api from the in-memory fakes the screen tests use (the made-up Nairobi of packages/fixtures), then
 * drives playwright-core's Chromium. The link reader and the poster port are the app's fixtures: no page is opened
 * and no network is called. The script also fails if the page asks anything but its own preview server for a file,
 * so a social link that went out, or a page that was fetched, would stop the run. It stops its own server when it
 * is done and touches no other process.
 *
 *   pnpm --filter @tonightly/fixtures build                                                     # once
 *   (cd apps/mobile && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api EXPO_PUBLIC_LINK_DELAY_MS=4000 npx expo export --platform web --output-dir dist)
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/ask/anywhere/dev/shots-pui11.mjs   # from apps/mobile
 *
 * Settings: PREVIEW_PORT (5180 to 5189), PREVIEW_DIST (the web build), SHOTS_OUT (the folder to write),
 * CHROMIUM_PATH (a Chromium to use when playwright-core has not downloaded its own).
 * The web build must be made with EXPO_PUBLIC_LINK_DELAY_MS=4000, so "Reading this page…" stays up long enough to shoot.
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
const { hubFake } = load("../../../explore/__tests__/hubFake.ts");
const { b17World } = load("../../../me/__tests__/b17Fake.ts");

const PORT = Number(process.env.PREVIEW_PORT ?? 5188);
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../../../dist"));
const OUT = resolve(process.env.SHOTS_OUT ?? join(here, "../../../../../../../.shots/pui11"));
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 390, height: 844 };

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!(await stat(join(DIST, "index.html")).catch(() => null))) {
  throw new Error(`No web build at ${DIST}. Run: (cd apps/mobile && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api EXPO_PUBLIC_LINK_DELAY_MS=4000 npx expo export --platform web --output-dir dist)`);
}

/** The made-up world the screens run on, a fresh one per page. */
let api = null;
function newWorld() {
  const hub = hubFake({ newAccount: false });
  api = { fetch: b17World().wrap(hub.fetch), phone: hub.phone, hub };
}

/** Signs in on the fake API, as the app would, and returns what the app keeps on the phone. */
async function signIn() {
  const post = (path, body) => api.fetch(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": "shots-pui11" }, body: JSON.stringify(body) });
  await post("/auth/otp/start", { phone: api.phone, deviceId: "shots-pui11" });
  const s = await (await post("/auth/otp/verify", { phone: api.phone, code: "123456", deviceId: "shots-pui11", platform: "web" })).json();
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

/** A 1 by 1 picture: the poster picker only needs a real PNG; the fixture reads a poster by its file name. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

/** What each state asks the sheet to do, and how to know it has drawn. */
const STATES = [
  { file: "web-reading", paste: "https://www.lantern-house.example/menu", wait: "link-reading", check: (t) => /Reading this page…/.test(t) },
  { file: "web-read", paste: "https://www.lantern-house.example/menu", wait: "link-answer", check: (t) => /Source: lantern-house\.example/.test(t) && /Checked/.test(t) },
  { file: "social", paste: "https://www.instagram.com/lantern.house/", wait: "link-social", check: (t) => /@lantern\.house/.test(t) && /I can't open Instagram links\. Send a screenshot instead\./.test(t) && /Send a screenshot/.test(t) },
  { file: "refused-private", paste: "http://192.168.1.4/admin", wait: "link-refused", check: (t) => t === "I can't open that page." },
  { file: "refused-login", paste: "https://members.example/login", wait: "link-refused", check: (t) => t === "I can't open that page." },
  { file: "poster-check", poster: "amapiano-friday.png", wait: "poster-check", check: (t) => /Check what we read/.test(t) && /Send to Plansy/.test(t), also: "poster-check-send" },
  { file: "poster-cant-read", poster: "holiday.png", wait: "poster-cant-read", check: (t) => t === "I can't read images yet. Add the details and a person on our team will check them." },
];

async function shoot(browser, scheme, state, saved) {
  newWorld();
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  const phoneSaved = saved ?? (await signIn());
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", s);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
  }, phoneSaved);
  const page = await ctx.newPage();
  const errors = [];
  const outside = [];
  const asked = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|status of 40[0-9]/.test(m.text()) && errors.push(m.text()));
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (/\/api\/ask/.test(r.url())) asked.push(r.url());
    // The page may ask its own preview server and nothing else: no page is opened, no social network is called.
    if (u.protocol.startsWith("http") && u.host !== `127.0.0.1:${PORT}`) outside.push(r.url());
  });
  try {
    await page.goto(`${BASE}/activity`);
    await page.getByTestId("activity").first().waitFor({ timeout: 30000 });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await page.getByRole("button", { name: "Ask Tilly" }).first().click();
    await page.getByTestId("tilly-tray").waitFor({ timeout: 10000 });
    if (state.paste) {
      await page.getByRole("textbox", { name: "Ask Tilly" }).fill(state.paste);
    } else {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 10000 }), page.getByRole("button", { name: "Send a photo or screenshot" }).click()]);
      await chooser.setFiles({ name: state.poster, mimeType: "image/png", buffer: PNG });
    }
    const target = page.getByTestId(state.wait).first();
    await target.waitFor({ timeout: 15000 });
    const text = ((await target.textContent()) ?? "").trim();
    if (!state.check(text)) throw new Error(`${scheme} ${state.file}: the card says "${text}"`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${state.file}-${scheme}.png`) });
    if (state.also) {
      await target.evaluate((el) => {
        for (let n = el; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 8) n.scrollTop = n.scrollHeight;
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(OUT, `${state.also}-${scheme}.png`) });
    }
    // Every button the state draws is at least 44 by 44.
    for (const b of await page.getByTestId("tilly-answers").getByRole("button").all()) {
      if (!(await b.isVisible())) continue;
      const box = await b.boundingBox();
      if (box && (box.width < 44 || box.height < 44)) throw new Error(`${scheme} ${state.file}: a button is ${Math.round(box.width)} by ${Math.round(box.height)}, under 44 by 44`);
    }
    if (outside.length) throw new Error(`${scheme} ${state.file}: the page asked outside its own server: ${outside.join(", ")}`);
    if (asked.length) throw new Error(`${scheme} ${state.file}: the Ask route was called`);
    if (await page.getByTestId("error-boundary").count()) throw new Error(`${scheme} ${state.file}: the error screen is up`);
    return `${scheme} ${state.file}: "${text.slice(0, 70)}"; no request outside the preview server; ${errors.length ? `page errors: ${[...new Set(errors)].join(" | ")}` : "no page errors"}`;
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
  console.error(e instanceof Error ? e.stack : e);
} finally {
  // Only the server this script started.
  await new Promise((done) => server.close(done));
}
process.exit(failed ? 1 : 0);

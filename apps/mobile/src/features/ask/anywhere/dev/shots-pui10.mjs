/**
 * Screenshots for UI plan row pui10: the Tilly sheet open over three screens (a place, a plan's home and
 * Activity), in light and dark, on a 390 by 844 phone. Saved as
 * .shots/pui10/<place|plan-home|activity>-sheet-<light|dark>.png at the repo root.
 *
 * It needs no database, no key and no account. One process serves the app's web build on ONE port
 * (default 5188) and answers /api from the in-memory fakes the screen tests use (the made-up Nairobi of
 * packages/fixtures), then drives playwright-core's Chromium. Nothing is asked of Tilly: the sheet is only
 * opened. It stops its own server when it is done and touches no other process.
 *
 *   pnpm --filter @tonightly/fixtures build                                                     # once
 *   (cd apps/mobile && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist)
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/ask/anywhere/dev/shots-pui10.mjs   # from apps/mobile
 *
 * Settings: PREVIEW_PORT (5180 to 5189), PREVIEW_DIST (the web build), SHOTS_OUT (the folder to write),
 * CHROMIUM_PATH (a Chromium to use when playwright-core has not downloaded its own).
 * It also measures the Tilly button on each screen and fails if it is under 44 by 44 or outside the screen.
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
const { fakePlanApi, CREW_ID, WANJIRU, OTIENO } = load("../../../plan/__tests__/fakePlanApi.ts");

// Nairobi has no daylight saving (+03:00). plan/logic/time.ts pulls in the UI kit, which node cannot load, so
// the three small helpers the plan needs are written out here.
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const dayOf = (at) => new Date(at.getTime() + 3 * 3600000).toISOString().slice(0, 10);
const isoAt = (day, minutes) => new Date(Date.parse(`${day}T00:00:00Z`) + (minutes - 180) * 60000).toISOString();

const PORT = Number(process.env.PREVIEW_PORT ?? 5188);
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../../../dist"));
const OUT = resolve(process.env.SHOTS_OUT ?? join(here, "../../../../../../../.shots/pui10"));
const BASE = `http://127.0.0.1:${PORT}`;
const VIEWPORT = { width: 390, height: 844 };

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!(await stat(join(DIST, "index.html")).catch(() => null))) {
  throw new Error(`No web build at ${DIST}. Run: (cd apps/mobile && EXPO_PUBLIC_PREVIEW_BUILD=1 EXPO_PUBLIC_TILLY=fixture EXPO_PUBLIC_API_URL=/api npx expo export --platform web --output-dir dist)`);
}

/** The made-up world each screen runs on, a fresh one per run. `phone` is the fake's own sign-in number. */
const WORLDS = {
  /** Place and Activity: the hub's places and feeds, plus Me's and Activity's routes. */
  hub() {
    const hub = hubFake({ newAccount: false });
    return { fetch: b17World().wrap(hub.fetch), phone: hub.phone, hub };
  },
  /** Plan home: the Plan routes, with a plan the crew of three is working on. */
  plan() {
    const plans = fakePlanApi();
    return { fetch: plans.fetch, phone: plans.auth.phone, plans };
  },
};
let api = null;

/** What each screen is called, how to reach it, and how to know it has drawn. */
const SCREENS = [
  { file: "place", world: "hub", route: () => `/place/${api.hub.places[0].id}`, root: "place", chip: /^About / },
  { file: "plan-home", world: "plan", route: (planId) => `/plan/${planId}`, root: "plan-home", chip: /^About / },
  { file: "activity", world: "hub", route: () => "/activity", root: "activity", chip: /^About your Activity/ },
];

/** Signs in on the fake API, as the app would, and returns what the app keeps on the phone and the access token. */
async function signIn() {
  const post = (path, body) => api.fetch(`http://api.test${path}`, { method: "POST", headers: { "x-device-id": "shots-pui10" }, body: JSON.stringify(body) });
  await post("/auth/otp/start", { phone: api.phone, deviceId: "shots-pui10" });
  const s = await (await post("/auth/otp/verify", { phone: api.phone, code: "123456", deviceId: "shots-pui10", platform: "web" })).json();
  return { saved: JSON.stringify({ refreshToken: s.refreshToken, sessionId: s.sessionId, user: s.user }), token: s.accessToken };
}

/** A plan for Friday a week ahead with the crew of three, made through the fake's own route. */
async function seedPlan(token) {
  const day = addDays(dayOf(new Date()), 7);
  const r = await api.fetch("http://api.test/plans", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "x-device-id": "shots-pui10", "content-type": "application/json" },
    body: JSON.stringify({ occasion: "dinner", crewId: CREW_ID, planDate: day, proposedWindow: { start: isoAt(day, 19 * 60 + 30), end: isoAt(day, 22 * 60) }, memberIds: [WANJIRU, OTIENO] }),
  });
  const body = await r.json();
  if (r.status >= 300) throw new Error(`could not make the plan: ${r.status} ${JSON.stringify(body)}`);
  api.plans.as(WANJIRU).join(body.plan.id);
  api.plans.as(OTIENO).join(body.plan.id);
  return body.plan.id;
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

async function shoot(browser, scheme, screen) {
  api = { ...WORLDS[screen.world]() };
  const { saved, token } = await signIn();
  const planId = screen.world === "plan" ? await seedPlan(token) : null;
  const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2, colorScheme: scheme, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", s);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
  }, saved);
  const page = await ctx.newPage();
  const errors = [];
  const asked = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/favicon|ERR_|status of 40[0-9]/.test(m.text()) && errors.push(m.text()));
  page.on("request", (r) => /\/api\/ask/.test(r.url()) && asked.push(r.url()));
  try {
    await page.goto(BASE + screen.route(planId));
    await page.getByTestId(screen.root).first().waitFor({ timeout: 30000 });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    const button = page.getByRole("button", { name: "Ask Tilly" });
    await button.first().waitFor({ timeout: 15000 });
    const b = await button.first().boundingBox();
    if (!b || b.width < 44 || b.height < 44) throw new Error(`${scheme} ${screen.file}: the Tilly button is ${b?.width} by ${b?.height}, under 44 by 44`);
    if (b.x < 0 || b.y < 0 || b.x + b.width > VIEWPORT.width || b.y + b.height > VIEWPORT.height) throw new Error(`${scheme} ${screen.file}: the Tilly button is outside the screen`);
    await button.first().click();
    await page.getByTestId("tilly-tray").waitFor({ timeout: 10000 });
    // While the subject cannot reach Tilly (SUBJECT_REACHES_TILLY is off) there is no chip.
    const chipText = (await page.getByTestId("tilly-context").count()) ? ((await page.getByTestId("tilly-context").textContent()) ?? "") : "";
    if (chipText) throw new Error(`${scheme} ${screen.file}: the chip says "${chipText}", but there should be none`);
    const prompts = await page.getByTestId("tilly-tray").getByRole("button").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    if (prompts.length !== 3) throw new Error(`${scheme} ${screen.file}: ${prompts.length} prompts, not 3`);
    if (prompts.some((p) => /\b(it|this)\b/i.test(p ?? ""))) throw new Error(`${scheme} ${screen.file}: a prompt refers to "it" or "this"`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `${screen.file}-sheet-${scheme}.png`) });
    if (asked.length) throw new Error(`${scheme} ${screen.file}: opening the sheet called the Ask route`);
    if (await page.getByTestId("error-boundary").count()) throw new Error(`${scheme} ${screen.file}: the error screen is up`);
    return `${scheme} ${screen.file}: button ${Math.round(b.width)}x${Math.round(b.height)} at (${Math.round(b.x)}, ${Math.round(b.y)}); chip "${chipText}"; prompts ${JSON.stringify(prompts)}; ${errors.length ? `page errors: ${[...new Set(errors)].join(" | ")}` : "no page errors"}`;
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
    for (const scheme of ["light", "dark"]) for (const screen of SCREENS) console.log(await shoot(browser, scheme, screen));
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

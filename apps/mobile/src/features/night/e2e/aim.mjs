/**
 * Aims at the night's ways to help while the page changes, in a phone-sized browser on made-up data.
 *
 * Whenever anything here moves, comes or goes, or after a tap that failed, it looks 100, 250, 500 and 900 ms later at
 * the place where each way stood before, and asks the browser what a press there would open. It must be that way, or
 * nothing. A way that did not move must answer all the time.
 *
 *   pnpm --filter @tonightly/fixtures build && EXPO_PUBLIC_PREVIEW_BUILD=1 pnpm --filter @tonightly/mobile build:web
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/night/e2e/aim.mjs     (from apps/mobile)
 *
 * Options: --dist <web build> (another build, to compare), --only <part of a name>, --tops (prints where each way
 * stands), --shots <folder>, --port <5180 to 5189>. Ends with 1 when a press would open something else.
 */
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { existsSync, mkdirSync } from "node:fs";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../../../../scripts/store-shots/server.mjs";
import { loadFakes, makeWorld } from "../../../../scripts/store-shots/world.mjs";

const mobile = fileURLToPath(new URL("../../../../", import.meta.url));
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] ?? ""; };
const PORT = Number(arg("port") ?? 5187);
if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
const DIST = resolve(arg("dist") ?? resolve(mobile, "dist"));
const TOPS = process.argv.includes("--tops");
const SHOTS = arg("shots");
const H = 3600_000;
const DELAYS = TOPS ? [] : [100, 250, 500, 900];

const { plan: planMod } = loadFakes();
const { fakeNightApi } = createRequire(import.meta.url)(resolve(mobile, "src/features/night/__tests__/fakeNightApi.ts"));
const { ME, WANJIRU, OTIENO, PLACES } = planMod;

/** Runs in the page: watches every frame, and keeps what a press would have opened. */
function watcher({ delays, clock }) {
  // The page's clock: starts at the hour of the scene, runs on, and can be moved.
  const Real = Date;
  const t0 = Real.now();
  window.__shift = 0;
  const at = () => clock + (Real.now() - t0) + window.__shift;
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(at()); } static now() { return at(); } };
  // What ticks every 15 seconds or slower ticks every second here.
  const every = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => every(fn, ms >= 15_000 ? 1000 : ms, ...a);
  window.open = () => null;
  const f = window.fetch;
  window.fetch = function (...a) { return f.apply(window, a); };

  const WAYS = /^(go-home-safe|act-(directions|ride|call|whatsapp)|going-home-ride-.+|trip-.+|call-999|call-112|contact-(whatsapp|sms)|home-ride-.+)$/;
  const A = (window.__aim = { step: "open", wrong: [], held: [], presses: 0, late: 0, moves: 0, quiet: 0 });
  const was = new Map();
  const moved = new Map();
  let due = [];
  const box = (e) => { const r = e.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  const name = (e) => e.getAttribute("data-testid") || e.getAttribute("aria-label") || e.textContent.slice(0, 30);
  const pressAt = (r) => [0.2, 0.5, 0.8].map((k) => {
    const e = document.elementFromPoint(r.x + r.w / 2, r.y + r.h * k);
    const b = e && e.closest('[role="button"],[role="radio"],[role="switch"],[role="link"],a,button,input');
    return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? name(b) : null;
  });
  const look = (why) => {
    const now = performance.now();
    due = due.filter((p) => {
      if (p.due > now) return true;
      // A busy machine drew this frame so late that the second is over: not the look it was meant to be. Counted on its own.
      if (now - p.due + p.ms > 975) { A.late += 1; return false; }
      const hits = pressAt(p.r);
      A.presses += hits.length;
      for (const h of hits) if (h && h !== p.id) A.wrong.push(`${p.step}: ${p.id} after ${p.ms} ms opens ${h}`);
      const q = document.querySelector(`[data-testid="${p.id}"]`);
      const e = q && box(q);
      if (e && Math.abs(e.y - p.r.y) <= 1 && Math.abs(e.x - p.r.x) <= 1 && was.has(p.id) && Math.abs(was.get(p.id).y - e.y) <= 1 && now - moved.get(p.id) > 1100 && hits[1] === null && !p.off) A.held.push(`${p.step}: ${p.id} did not move and takes no press after ${p.ms} ms`);
      return false;
    });
    const seen = new Map();
    for (const e of document.querySelectorAll("[data-testid]")) {
      const id = e.getAttribute("data-testid");
      if (!WAYS.test(id) || id === "trip-contact" || e.getAttribute("role") !== "button" && e.tagName !== "BUTTON") continue;
      const r = box(e);
      if (r) seen.set(id, { ...r, off: e.disabled || e.getAttribute("aria-disabled") === "true" });
    }
    let change = why;
    for (const [id, r] of was) { const n = seen.get(id); if (!n || Math.abs(n.y - r.y) > 1 || Math.abs(n.x - r.x) > 1) change = true; }
    for (const id of seen.keys()) if (!was.has(id)) change = true;
    if (change) {
      A.moves += 1;
      A.quiet = now;
      for (const [id, r] of was) for (const ms of delays) due.push({ id, r, ms, due: now + ms, step: A.step, off: r.off });
    }
    for (const [id, n] of seen) { const r = was.get(id); if (!r || Math.abs(n.y - r.y) > 1 || Math.abs(n.x - r.x) > 1) moved.set(id, now); }
    was.clear();
    for (const [id, r] of seen) was.set(id, r);
  };
  // A tap counts as a change from the tap itself on.
  A.mark = (step) => { A.step = step; if (step.startsWith("tap")) look(true); };
  A.tops = () => Object.fromEntries([...was].map(([id, r]) => [id, Math.round(r.y)]));
  A.done = () => !due.length && performance.now() - A.quiet > 1200;
  const loop = () => { look(false); requestAnimationFrame(loop); };
  addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = "*,*::before,*::after{caret-color:transparent!important}";
    document.head.appendChild(s);
    requestAnimationFrame(loop);
  });
}

const json = (status, value) => ({ status, contentType: "application/json", body: JSON.stringify(value) });
const no = (status, code, message) => json(status, { error: { code, message } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One made-up night and one phone. `hour`: counted from its start. */
async function scene(browser, origin, { width, big, hour = 1, status = "happened", booked = false, asked = false, contact = true, friend = false, place = null, copy = false, motion = false, before = null, page: path = "directions" }) {
  const start = Date.parse("2027-02-05T17:00:00.000Z");
  const made = start - 48 * H;
  let now = made;
  const api = planMod.fakePlanApi({ now: () => now });
  const world = makeWorld({ now: made });
  const s = await world.signIn(`aim-${width}-${Math.random()}`);
  const call = async (url, init) => (await api.fetch(`http://api.test${url}`, init)).json();
  const { plan } = await call("/plans", { method: "POST", body: JSON.stringify({ occasion: "dinner", planDate: "2027-02-05", proposedWindow: { start: new Date(start).toISOString(), end: new Date(start + 3 * H).toISOString() }, memberIds: [WANJIRU, OTIENO] }) });
  api.as(WANJIRU).join(plan.id);
  api.as(OTIENO).join(plan.id);
  await call(`/plans/${plan.id}/pitches`, { method: "POST", body: JSON.stringify({ placeId: PLACES[0].id, source: "search" }) });
  api.lock(plan.id);
  if (friend) api.asFriendOf(plan.id, WANJIRU);
  if (booked) api.booked(plan.id, { placeId: PLACES[0].id, slot: new Date(start).toISOString() });
  if (asked) api.booked(plan.id, { placeId: PLACES[0].id, slot: new Date(start).toISOString(), state: "handed_off", label: "Waiting for the venue", confirmedSlot: null });
  api.plans.get(plan.id).status = asked ? "booking" : status;
  now = start + hour * H;
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], now: () => now });
  /** Per kind of call: ms to wait, or the answer to give instead. */
  const rule = { plan: {}, place: {}, night: {}, here: {}, home: {}, ask: {}, booking: {} };
  const ctx = await browser.newContext({ viewport: { width, height: 3200 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: motion ? "no-preference" : "reduce", timezoneId: "Africa/Nairobi", locale: "en-GB", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await ctx.route((u) => u.origin !== origin, (r) => r.abort());
  await ctx.route((u) => u.origin === origin && u.pathname.startsWith("/api"), async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const p = u.pathname.slice(4);
    const m = req.method();
    const on = /^\/plans\/[^/]+\/night/.test(p);
    const kind = on ? (p.endsWith("/here") ? "here" : p.endsWith("/ask-home-safe") ? "ask" : p.endsWith("/home-safe") ? "home" : "night") : /bookings/.test(p) ? "booking" : p.startsWith("/plans") ? "plan" : p.startsWith("/places/") ? "place" : null;
    const r = kind ? { ...rule[kind] } : {};
    if (r.wait) await (r.wait instanceof Promise ? r.wait : sleep(r.wait));
    try {
      if (r.fail === "network") return await route.abort("connectionfailed");
      if (r.fail) return await route.fulfill(r.fail);
      if (on) {
        try {
          const route_ = { here: "nightHere", home: "nightHomeSafe", ask: "nightAskHomeSafe", night: "getNight" }[kind];
          return await route.fulfill(json(200, night.as(ME).call(route_, { params: { planId: plan.id } })));
        } catch (e) { return await route.fulfill(no(e.status ?? 500, e.code ?? "internal", e.message)); }
      }
      if (p === "/v1/events") return await route.fulfill(json(200, { accepted: 0, duplicates: 0, rejected: 0, reasons: {} }));
      const init = { method: m, headers: req.headers(), body: req.postData() ?? undefined };
      const a = kind ? await api.fetch(`http://api.test${p}${u.search}`, init) : await world.api(`http://api.test${p}${u.search}`, init);
      const out = a.status === 204 ? "" : await a.text();
      if (kind === "place" && place && a.ok) { const v = JSON.parse(out); Object.assign(v.place, place); return await route.fulfill(json(200, v)); }
      return await route.fulfill({ status: a.status, contentType: "application/json", body: out });
    } catch { /* The page was closed meanwhile. */ }
  });
  const user = { ...s.user, id: ME };
  await ctx.addInitScript(({ saved, me, contact: c }) => {
    if (location.protocol === "about:" || localStorage.getItem("tonightly.session")) return;
    localStorage.setItem("tonightly.session", saved);
    localStorage.setItem("tonightly.first-open-seen", "1");
    if (c) localStorage.setItem(`tonightly.night.contact.${me}`, JSON.stringify({ name: "Zawadi", phone: "+254700000222" }));
  }, { saved: JSON.stringify({ refreshToken: s.refreshToken, sessionId: s.sessionId, user }), me: ME, contact });
  await ctx.addInitScript(watcher, { delays: DELAYS, clock: now });
  // Letters at twice their size: the browser's own setting for it.
  if (big) await ctx.addInitScript(() => addEventListener("DOMContentLoaded", () => { const e = document.createElement("style"); e.textContent = "html{-webkit-text-size-adjust:200%!important;text-size-adjust:200%!important}"; document.head.appendChild(e); }));
  const url = `${origin}/plan/${plan.id}/${path}`;
  const errs = { errors, wrong: [], held: [], presses: 0, late: 0, moves: 0 };
  const take = async () => {
    const a = await page.evaluate(() => ({ wrong: window.__aim.wrong, held: window.__aim.held, presses: window.__aim.presses, late: window.__aim.late, moves: window.__aim.moves }));
    errs.wrong.push(...a.wrong); errs.held.push(...a.held); errs.presses += a.presses; errs.late += a.late; errs.moves += a.moves;
  };
  const t = {
    page, rule, night, api, planId: plan.id, ctx,
    mark: (step) => page.evaluate((x) => window.__aim.mark(x), step),
    /** Taps a part once it takes a tap, and says so to the watcher. */
    async tap(id) {
      await page.waitForFunction((x) => { const e = document.querySelector(`[data-testid="${x}"]`); if (!e) return false; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!h && e.contains(h); }, id, { timeout: 8000 });
      await t.mark(`tap ${id}`);
      await page.getByTestId(id).first().click({ force: true });
    },
    there: (id, timeout = 8000) => page.getByTestId(id).first().waitFor({ timeout }),
    /** Waits until nothing has moved for a while and every press has been tried. */
    rest: () => page.waitForFunction(() => window.__aim.done(), null, { timeout: 15_000 }),
    shift: (ms) => { now += ms; return page.evaluate((x) => { window.__shift += x; }, ms); },
    tops: () => page.evaluate(() => window.__aim.tops()),
    setNow: (h) => { now = start + h * H; },
    async close() { await take(); await ctx.close(); return errs; },
  };
  if (before) before(t);
  if (copy) {
    // An earlier look at the night page left the card on the phone.
    await page.goto(`${origin}/plan/${plan.id}/directions`);
    await page.waitForFunction((k) => !!localStorage.getItem(k), `tonightly.night.card.${ME}.${plan.id}`, { timeout: 10_000 });
    await page.goto("about:blank");
    if (typeof copy === "function") copy(t);
  }
  await page.goto(url, { waitUntil: "commit" });
  return t;
}

const DOWN = { fail: no(500, "internal", "Something failed.") };
const REFUSED = { fail: no(409, "conflict", "This plan isn't on right now.") };
const settle = async (t, id = "night-im-home") => { await t.there(id); await t.rest(); };

/** Each: what stands, and what changes. */
const SCENES = [
  ["home, not sent", { hour: 3.5 }, async (t) => { await settle(t); t.rule.home = { fail: "network" }; await t.tap("night-im-home"); await t.there("night-tell-again"); await t.rest(); await t.tap("night-tell-again"); await sleep(400); await t.rest(); await t.mark("sent by itself"); t.rule.home = { wait: 700 }; await t.page.waitForFunction(() => !document.querySelector('[data-testid="night-tell-again"]'), null, { timeout: 8000 }); await sleep(1000); await t.rest(); }],
  ["home, refused", { hour: 1, friend: true }, async (t) => { await settle(t); t.rule.home = { ...REFUSED, wait: 300 }; await t.tap("night-im-home"); await t.there("night-check-again"); await t.rest(); await t.tap("night-check-again"); await sleep(600); await t.rest(); }],
  ["home, sent", { hour: 3.5 }, async (t) => { await settle(t); t.rule.home = { wait: 600 }; await t.tap("night-im-home"); await t.there("night-home-done"); await sleep(900); await t.rest(); }],
  ["here, not sent, then sent", { hour: 0.2, status: "locked" }, async (t) => { await settle(t); t.rule.here = { fail: "network" }; await t.tap("were-here"); await t.there("here-error"); await t.rest(); t.rule.here = { wait: 500 }; await t.tap("were-here"); await sleep(800); await t.rest(); }],
  ["home said elsewhere, late", { hour: 3.5, before: (t) => { t.rule.night = { wait: 1800 }; t.night.as(ME).call("nightHomeSafe", { params: { planId: t.planId } }); } }, async (t) => { await t.there("night-home-done"); await t.rest(); }],
  ["slow plan, no copy", { hour: 3.5, before: (t) => { t.rule.plan = { wait: 2500 }; } }, async (t) => { await t.there("night-wait"); await settle(t); }],
  ["very slow plan, no copy", { hour: 3.5, before: (t) => { t.rule.plan = { wait: 11_800 }; } }, async (t) => { await t.page.getByText("Still opening your night").waitFor({ timeout: 14_000 }); await t.there("night-im-home", 15_000); await t.rest(); }],
  ["no plan, then it comes", { hour: 3.5, before: (t) => { t.rule.plan = DOWN; } }, async (t) => { await t.there("load-failed"); await t.rest(); t.rule.plan = { wait: 300 }; await t.tap("try-load-again"); await settle(t); }],
  ["not in the plan", { hour: 3.5, before: (t) => { t.rule.plan = { wait: 900, fail: no(404, "not_found", "No such plan.") }; } }, async (t) => { await t.page.getByText("This plan isn't open to you").waitFor(); await t.rest(); }],
  ["a copy, then the answer", { hour: 3.5, copy: (t) => { t.rule.plan = { wait: 2600 }; } }, async (t) => { await settle(t); await sleep(1500); await t.rest(); }],
  ["slow place, WhatsApp only", { hour: 1, place: { phone: null }, before: (t) => { t.rule.place = { wait: 1500 }; } }, async (t) => { await settle(t); await t.there("act-whatsapp"); await t.rest(); }],
  ["no internet, and back", { hour: 3.5 }, async (t) => { await settle(t); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],
  ["no internet, and back, with motion", { hour: 3.5, motion: true }, async (t) => { await settle(t); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(900); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(900); await t.rest(); }],
  ["somebody is there before the start", { hour: -1, status: "locked" }, async (t) => { await settle(t, "act-directions"); await t.tap("were-here"); await t.rest(); await t.mark("they are there"); t.api.plans.get(t.planId).status = "happened"; await settle(t); }],
  ["the place shuts", { hour: -1, status: "locked", before: (t) => { t.rule.plan = {}; } }, async (t) => { await settle(t, "act-ride"); await t.mark("shut"); for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_temporarily"; await t.page.waitForFunction(() => !document.querySelector('[data-testid="act-ride"]'), null, { timeout: 8000 }); await t.rest(); }],
  ["the start passes", { hour: -0.05, status: "locked", booked: true }, async (t) => { await settle(t, "act-directions"); await t.mark("the start"); await t.shift(0.2 * H); await settle(t); }],
  ["6am passes", { hour: 9.9 }, async (t) => { await settle(t); await t.mark("6am"); await t.shift(0.3 * H); await t.there("take-prompt"); await t.rest(); }],
  ["the day before, slow booking", { hour: -24, status: "locked", booked: true, before: (t) => { t.rule.booking = { wait: 1800 }; } }, async (t) => { await settle(t, "act-directions"); await sleep(1200); await t.rest(); await t.tap("act-calendar"); await sleep(300); await t.rest(); }],
  ["an hour to go, slow place", { hour: -1, status: "locked", before: (t) => { t.rule.place = { wait: 1600 }; } }, async (t) => { await settle(t, "act-directions"); await sleep(900); await t.rest(); }],
  ["time to leave", { hour: -0.9, status: "locked" }, async (t) => { await settle(t, "act-directions"); await t.mark("leave"); await t.shift(0.3 * H); await sleep(1300); await t.rest(); }],
  ["called off", { hour: 1, status: "cancelled", before: (t) => { t.rule.plan = { wait: 1500 }; } }, async (t) => { await settle(t, "night-card"); }],
  ["Home safe, not sent", { hour: 3.5, page: "home-safe" }, async (t) => { await settle(t, "im-home"); t.rule.home = { fail: "network" }; await t.tap("im-home"); await t.there("home-done"); await sleep(500); await t.rest(); await t.tap("tell-again"); await sleep(600); await t.rest(); await t.mark("sent by itself"); t.rule.home = {}; await t.page.waitForFunction(() => !document.querySelector('[data-testid="tell-again"]'), null, { timeout: 8000 }); await t.rest(); }],
  ["Home safe, slow plan", { hour: 1, page: "home-safe", before: (t) => { t.rule.plan = { wait: 2500 }; } }, async (t) => { await settle(t, "im-home"); }],
  ["Home safe, no plan, then it comes", { hour: 1, page: "home-safe", before: (t) => { t.rule.plan = DOWN; } }, async (t) => { await t.there("load-failed"); await t.rest(); t.rule.plan = { wait: 300 }; await t.mark("again"); await t.page.getByText("Try again", { exact: true }).click(); await settle(t, "im-home"); }],
  ["Home safe, the contact changes", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.tap("contact-edit"); await t.there("contact-form"); await t.rest(); await t.tap("contact-save"); await t.there("contact-whatsapp"); await t.rest(); await t.tap("contact-edit"); await t.tap("contact-remove"); await t.rest(); }],
  ["Home safe, no internet, and back", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],
];

/** Where each way stands, at rest: for the table against another build. */
const PLACES_AT = [-24, -3, -1, -0.5].flatMap((hour) => [["locked", {}], ["locked, booked", { booked: true }], ["booked, friend", { booked: true, friend: true }], ["friend", { friend: true }], ["somebody there", { status: "happened" }], ["walk-in place", { place: { bookingMethod: "walk_in" } }], ["walk-in place, friend", { friend: true, place: { bookingMethod: "walk_in" } }], ["not confirmed", { asked: true }], ["not confirmed, friend", { asked: true, friend: true }]].map(([n, o]) => [`${hour} h, ${n}`, { hour, status: "locked", ...o }, (t) => settle(t, "act-directions")]))
  .concat([0.2, 3.5, 14].flatMap((hour) => [[`${hour} h`, { hour }, (t) => settle(t, "act-directions")], [`${hour} h, Home safe`, { hour, page: "home-safe" }, (t) => settle(t, "call-999")]]));

const only = arg("only");
/** "1/2": every second scene, to run two at once. */
const [part, parts] = (arg("part") ?? "1/1").split("/").map(Number);
const jobs = (TOPS ? PLACES_AT : SCENES).filter(([n], i) => (!only || n.includes(only)) && i % parts === part - 1).flatMap((s) => [320, 393, 430].flatMap((width) => [false, true].map((big) => ({ s, width, big }))));
if (!existsSync(resolve(DIST, "index.html"))) throw new Error(`No web build at ${DIST}.`);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const server = await startServer({ port: PORT, dist: DIST, getWorld: () => null });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined) });
const all = { wrong: 0, held: 0, presses: 0, late: 0, moves: 0, failed: 0 };
const tops = {};
const worker = async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [name, o, go] = j.s;
    const label = `${name}, ${j.width}${j.big ? ", double" : ""}`;
    let t;
    try {
      t = await scene(browser, server.origin, { ...o, width: j.width, big: j.big });
      await go(t);
      if (TOPS) tops[label] = await t.tops();
      if (SHOTS) await t.page.screenshot({ path: resolve(SHOTS, `${label.replace(/[^\w.-]+/g, "-")}.png`) });
      const r = await t.close();
      all.presses += r.presses; all.late += r.late; all.moves += r.moves;
      for (const k of ["wrong", "held"]) { const list = [...new Set(r[k])]; all[k] += r[k].length; if (list.length) console.log(`${k === "wrong" ? "WRONG" : "HELD "} ${label}\n    ${list.slice(0, 8).join("\n    ")}${list.length > 8 ? `\n    and ${list.length - 8} more` : ""}`); }
      if (r.errors.length) { all.failed += 1; console.log(`PAGE ERROR ${label}: ${r.errors[0]}`); }
    } catch (e) {
      all.failed += 1;
      console.log(`FAILED ${label}: ${String(e.message).split("\n")[0]}`);
      if (SHOTS) await t?.page.screenshot({ path: resolve(SHOTS, `failed-${label.replace(/[^\w.-]+/g, "-")}.png`) }).catch(() => undefined);
      await t?.ctx.close().catch(() => undefined);
    }
  }
};
try {
  await Promise.all(Array.from({ length: Number(arg("jobs") ?? Math.max(2, cpus().length * 2)) }, worker));
} finally {
  await browser.close();
  await server.close();
}
if (TOPS) console.log(JSON.stringify(tops));
else console.log(`${all.presses} presses after ${all.moves} changes: ${all.wrong} open something else; ${all.held} on a way that did not move got no answer; ${all.failed} scenes failed; ${all.late} looks came too late to count`);
process.exit(all.wrong || all.held || all.failed ? 1 : 0);

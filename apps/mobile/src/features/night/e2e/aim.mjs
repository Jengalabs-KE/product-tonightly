/**
 * Aims at everything that takes a press on the night page and on Home safe while the page changes, in a phone-sized
 * browser on made-up data.
 *
 * Whenever anything moves, comes or goes, or after a tap, it looks 100, 250, 500, 750 and 900 ms later at five points of
 * the place where each thing stood before (the middle and near each side), and asks the browser what a press there would
 * open. It must be that thing, or nothing. A way to help that did not move must answer at each of them. 999 and 112 must
 * answer wherever they stood before and stand now.
 * It asks each time too: is a word of the page in view? And when a way to help was in view before: is one now, or else
 * the page's first words? A way that new words push down and out of view, on a page that grows, is counted on its own.
 * So is a press on the place of something that stood there for less than 50 ms, one or two drawings: nobody can aim at it.
 * Each moment runs in the window of a real phone (320 x 568, 393 x 852, 430 x 932), at the top of the page and scrolled
 * to its end, with normal and with double letters.
 *
 *   pnpm --filter @tonightly/fixtures build && EXPO_PUBLIC_PREVIEW_BUILD=1 pnpm --filter @tonightly/mobile build:web
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/night/e2e/aim.mjs     (from apps/mobile)
 *
 * Options: --dist <web build> (another build, to compare), --only <part of a name>, --tops (prints where each way
 * stands), --touch (a real finger, see TOUCHES), --scroll (a real finger that scrolls, see SCROLLS), --part 1/4, --shots <folder>, --port <5180 to 5189>. Ends with 1 when a
 * press would open something else.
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
const HIGH = { 320: 568, 393: 852, 430: 932 };
const DELAYS = TOPS ? [] : [100, 250, 500, 750, 900];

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
  const ALL = '[role="button"],[role="radio"],[role="switch"],[role="checkbox"],[role="link"],a,button,input';
  const A = (window.__aim = { step: "open", wrong: [], held: [], empty: [], gone: [], sights: 0, grown: 0, brief: 0, presses: 0, late: 0, moves: 0, quiet: 0 });
  const was = new Map();
  const moved = new Map();
  /** Since when each thing stands where it stands. */
  const since = new Map();
  let due = [];
  let sights = [];
  const box = (e) => { const r = e.getBoundingClientRect(); return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  /** Where the page can be seen: what has scrolled out under a line above it is not aimed at there. */
  const shown = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); return [r.top, r.bottom]; } return [0, innerHeight]; };
  // A thing without a name of its own is itself only: its words may change.
  const own = new WeakMap();
  let n = 0;
  const name = (e) => { const a = e.getAttribute("data-testid") || e.getAttribute("aria-label"); if (a) return a; if (!own.has(e)) own.set(e, `${e.textContent.slice(0, 30)}#${++n}`); return own.get(e); };
  const pointsOf = (r) => [[0.5, 0.5], [0.5, 0.12], [0.5, 0.88], [0.06, 0.5], [0.94, 0.5]].map(([kx, ky]) => [r.x + r.w * kx, r.y + r.h * ky]);
  const inView = ([x, y], [from, to]) => x >= 0 && y >= from && x < innerWidth && y < to;
  /** In the drawn shape: its corners are round, and a press beside them is not on it. */
  const within = ([x, y], b) => {
    const r = { x: b.x + 2, y: b.y + 2, w: b.w - 4, h: b.h - 4 };
    const k = Math.min(r.w, r.h) / 2;
    const dx = Math.max(r.x + k - x, x - r.x - r.w + k, 0);
    const dy = Math.max(r.y + k - y, y - r.y - r.h + k, 0);
    return Math.hypot(dx, dy) < k;
  };
  /** Whether something else stood there in the last second: then a press may have been meant for that. On a phone a small button takes one a few points around itself too. */
  let past = [];
  const others = (id, [x, y], now) => past.some((l) => l.at > now - 1250 && [...l.seen].some(([o, b]) => o !== id && x >= b.x - 5 && x <= b.x + b.w + 5 && y >= b.y - 5 && y <= b.y + b.h + 5));
  A.press = (x, y) => {
    const e = document.elementFromPoint(x, y);
    const b = e && e.closest(ALL);
    return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" ? name(b) : null;
  };
  /** The page that scrolls and is on the screen. */
  A.scroller = () => [...document.querySelectorAll("div")].find((e) => e.clientHeight > innerHeight / 2 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.querySelector('[data-testid="steady-words"],[role="heading"]'));
  const part = (r, [from, to]) => Math.min(r.y + r.h, to) - Math.max(r.y, from);
  const waysIn = (seen) => [...seen].filter(([id, r]) => WAYS.test(id) && !r.off && part(r, r.shown) >= Math.min(24, r.h)).map(([id]) => id);
  /** How many words of the page are in view, and whether its first ones are. */
  A.words = () => {
    const p = A.scroller();
    if (!p) return null;
    const v = p.getBoundingClientRect();
    const range = document.createRange();
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let count = 0, first = null;
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (!t.data.trim()) continue;
      range.selectNodeContents(t);
      const q = range.getBoundingClientRect();
      if (!q.width) continue;
      const is = Math.min(q.bottom, v.bottom) - Math.max(q.top, v.top) >= Math.min(8, q.height);
      first ??= is;
      if (is) count += 1;
    }
    return { count, first: !!first };
  };
  /** A way to help was in view since the page was last scrolled. */
  let hadWay = false;
  /** How high its words were then. */
  let wasHigh = 0;
  const high = () => document.querySelector('[data-testid="steady-words"]')?.getBoundingClientRect().height ?? 0;
  A.sight = () => { const w = A.words(); return { ways: waysIn(was), words: w?.count ?? 0, first: !!w?.first }; };
  const near = (a, b) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.w - b.w) <= 1 && Math.abs(a.h - b.h) <= 1;
  const look = (why) => {
    if (A.blind) return;
    const now = performance.now();
    // Where everything stands in this drawing comes first: what moved just now is not what stands still.
    const seen = new Map();
    for (const e of document.querySelectorAll(ALL)) {
      // A sheet is a window of its own.
      if (e.closest('[data-testid="sheet-room"]')) continue;
      const id = name(e);
      const r = box(e);
      if (r) seen.set(id, { ...r, shown: shown(e), off: e.disabled || e.getAttribute("aria-disabled") === "true" });
    }
    for (const [id, n] of seen) { const r = was.get(id); if (!r || !near(n, r)) moved.set(id, now); }
    past = [...past.filter((l) => l.at > now - 1250), { at: now, seen }];
    due = due.filter((p) => {
      if (p.due > now) return true;
      // A busy machine drew this frame so late that the second is over: not the look it was meant to be. Counted on its own.
      if (now - p.due + p.ms > 975) { A.late += 1; return false; }
      const q = seen.get(p.id);
      const stands = q && WAYS.test(p.id) && near(q, p.r) && now - moved.get(p.id) > 1200 && !p.off && !q.off;
      for (const pt of pointsOf(p.r)) {
        if (!inView(pt, p.r.shown) || (q && !inView(pt, q.shown))) continue;
        const h = A.press(...pt);
        A.presses += 1;
        if (h && h !== p.id && p.brief) A.brief += 1;
        else if (h && h !== p.id) A.wrong.push(`${p.step}: ${p.id} after ${p.ms} ms opens ${h}`);
        if (h === null && (stands || (/^call-/.test(p.id) && q && within(pt, q) && !others(p.id, pt, now)))) A.held.push(`${p.step}: ${p.id} did not move and takes no press after ${p.ms} ms`);
      }
      return false;
    });
    const ways = waysIn(seen);
    if (ways.length) { hadWay = true; wasHigh = high(); }
    for (const s of sights.filter((x) => x.due <= now)) {
      const w = A.words();
      // No page is drawn yet.
      if (!w) continue;
      A.sights += 1;
      if (!w.count) A.empty.push(`${s.step}: no word in view after ${s.ms} ms`);
      if (hadWay && !ways.length && !w.first && high() > wasHigh + 1) A.grown += 1;
      else if (hadWay && !ways.length && !w.first) A.gone.push(`${s.step}: no way to help in view after ${s.ms} ms`);
    }
    sights = sights.filter((x) => x.due > now);
    let change = why;
    for (const [id, r] of was) { const n = seen.get(id); if (!n || !near(n, r)) change = true; }
    for (const id of seen.keys()) if (!was.has(id)) change = true;
    if (change) {
      A.moves += 1;
      A.quiet = now;
      for (const ms of delays) sights.push({ ms, due: now + ms, step: A.step });
      for (const [id, r] of was) for (const ms of delays) due.push({ id, r, ms, due: now + ms, step: A.step, off: r.off, brief: now - (since.get(id) ?? 0) < 50 });
      for (const [id, n] of seen) { const r = was.get(id); if (!r || !near(n, r)) since.set(id, now); }
    }
    // What creeps by less than a point a drawing has moved too, once it is a point away.
    for (const [id, r] of seen) { const o = was.get(id); if (o && near(o, r)) seen.set(id, { ...o, off: r.off }); }
    was.clear();
    for (const [id, r] of seen) was.set(id, r);
  };
  /** Where a finger goes that is meant for this: one of its five points, when it can be seen. */
  A.point = (id, k) => { const e = document.querySelector(`[data-testid="${id}"]`); const r = box(e); const pt = pointsOf(r)[k]; return inView(pt, shown(e)) ? pt : null; };
  window.__clicks = [];
  addEventListener("click", (e) => { const b = e.target.closest?.(ALL); if (b) window.__clicks.push({ id: name(b), after: performance.now() - A.quiet }); }, true);
  // A tap counts as a change from the tap itself on.
  A.mark = (step) => { A.step = step; if (step.startsWith("tap")) look(true); };
  // To the end of the page, as a person scrolls: what stood somewhere before that is no longer aimed at.
  A.end = () => {
    for (const e of document.querySelectorAll("div")) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight / 2) e.scrollTop = e.scrollHeight;
    // Nobody aims in the same moment as they scroll.
    A.blind = true;
  };
  A.over = () => { A.blind = false; due = []; sights = []; hadWay = false; was.clear(); moved.clear(); look(false); due = []; sights = []; };
  A.boxes = () => [...was].map(([id, r]) => ({ id, ...r }));
  A.tops = () => Object.fromEntries([...was].filter(([id]) => WAYS.test(id)).map(([id, r]) => [id, Math.round(r.y)]));
  A.done = () => !due.length && performance.now() - A.quiet > 1200;
  // After the drawing, not before it: only what is on the screen can be pressed.
  const after = new MessageChannel();
  after.port1.onmessage = () => look(false);
  const loop = () => { after.port2.postMessage(0); requestAnimationFrame(loop); };
  addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style");
    s.textContent = "*,*::before,*::after{caret-color:transparent!important}";
    document.head.appendChild(s);
    requestAnimationFrame(loop);
  });
}

const json = (status, value) => ({ status, contentType: "application/json", body: JSON.stringify(value) });
const no = (status, code, message) => json(status, { error: { code, message } });
/** A plan that is being decided. */
const UNDECIDED = "gathering";
/** Said on another phone, and this one hears of it only when `t.hear` is called. */
const SAID = (t) => { t.night.as(ME).call("nightHomeSafe", { params: { planId: t.planId } }); t.rule.night = { wait: new Promise((done) => { t.hear = done; }) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One made-up night and one phone. `hour`: counted from its start. */
async function scene(browser, origin, { width, big, hour = 1, status = "happened", booked = false, asked = false, contact = true, friend = false, place = null, open = false, view = "top", tall = false, copy = false, motion = false, before = null, page: path = "directions" }) {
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
  if (!open) api.lock(plan.id);
  if (friend) api.asFriendOf(plan.id, WANJIRU);
  if (booked) api.booked(plan.id, { placeId: PLACES[0].id, slot: new Date(start).toISOString() });
  if (asked) api.booked(plan.id, { placeId: PLACES[0].id, slot: new Date(start).toISOString(), state: "handed_off", label: "Waiting for the venue", confirmedSlot: null });
  if (!open) api.plans.get(plan.id).status = asked ? "booking" : status;
  now = start + hour * H;
  const night = fakeNightApi({ members: [ME, WANJIRU, OTIENO], now: () => now });
  /** Per kind of call: ms to wait, or the answer to give instead. */
  const rule = { plan: {}, place: {}, night: {}, here: {}, home: {}, ask: {}, booking: {} };
  const ctx = await browser.newContext({ viewport: { width, height: tall ? 3200 : HIGH[width] }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: motion ? "no-preference" : "reduce", timezoneId: "Africa/Nairobi", locale: "en-GB", serviceWorkers: "block" });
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
  const errs = { errors, wrong: [], held: [], empty: [], gone: [], sights: 0, grown: 0, brief: 0, presses: 0, late: 0, moves: 0 };
  const take = async () => {
    const a = await page.evaluate(() => ({ wrong: window.__aim.wrong, held: window.__aim.held, empty: window.__aim.empty, gone: window.__aim.gone, sights: window.__aim.sights, grown: window.__aim.grown, brief: window.__aim.brief, presses: window.__aim.presses, late: window.__aim.late, moves: window.__aim.moves }));
    errs.wrong.push(...a.wrong); errs.held.push(...a.held); errs.empty.push(...a.empty); errs.gone.push(...a.gone); errs.sights += a.sights; errs.grown += a.grown; errs.brief += a.brief; errs.presses += a.presses; errs.late += a.late; errs.moves += a.moves;
  };
  let ended = false;
  const t = {
    page, rule, night, api, planId: plan.id, ctx,
    mark: (step) => page.evaluate((x) => window.__aim.mark(x), step),
    /** Taps a part once it takes a tap, and says so to the watcher. */
    async tap(id) {
      await t.there(id);
      await t.toEnd();
      // Not whole in sight: scrolled to first, as a person would. Else the browser does it itself, in the middle of the press.
      await t.toSight(id);
      await page.waitForFunction((x) => { const e = document.querySelector(`[data-testid="${x}"]`); if (!e) return false; const r = e.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!h && e.contains(h); }, id, { timeout: 8000 });
      await t.mark(`tap ${id}`);
      await page.getByTestId(id).first().click({ force: true });
    },
    async there(id, timeout = 8000) { await page.getByTestId(id).first().waitFor({ timeout }); await t.toEnd(); },
    /** Pressed by the program, wherever the page is scrolled to. */
    click: (id) => page.evaluate((x) => document.querySelector(`[data-testid="${x}"]`).click(), id),
    toSight: (id) => page.evaluate((x) => { const e = document.querySelector(`[data-testid="${x}"]`); const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) { e.scrollIntoView({ block: "nearest" }); window.__aim.over(); } }, id),
    /** The same for a part that has only words. */
    async hit(role, words, first) {
      const e = page.getByRole(role, { name: words }).first();
      await e.waitFor({ timeout: 8000 });
      await t.toEnd();
      await e.evaluate((x) => { const q = x.getBoundingClientRect(); if (q.top < 0 || q.bottom > innerHeight) { x.scrollIntoView({ block: "center" }); window.__aim.over(); } });
      await sleep(1100);
      first?.();
      await t.mark(`tap ${words}`);
      await e.click({ force: true });
    },
    /** Types. The field is in sight and has the keys first, so that the browser does not scroll to it by itself. */
    async type(id, words) {
      const e = page.getByTestId(id);
      await e.evaluate((x) => { const q = x.getBoundingClientRect(); if (q.top < 60 || q.bottom > innerHeight - 20) x.scrollIntoView({ block: "center" }); x.focus({ preventScroll: true }); window.__aim.over(); });
      await sleep(300);
      await e.fill(words);
    },
    gone: (id) => page.waitForFunction((x) => !document.querySelector(`[data-testid="${x}"]`), id, { timeout: 8000 }),
    /** Once, in the runs that look at the end of the page. */
    async toEnd() { if (view !== "end" || ended) return; ended = true; await page.evaluate(() => window.__aim.end()); await sleep(200); await page.evaluate(() => window.__aim.over()); },
    /** Waits until nothing has moved for a while and every press has been tried. */
    async rest() { await page.waitForFunction(() => window.__aim.done(), null, { timeout: 15_000 }); if (view === "end" && !ended) await t.toEnd(); },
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
  ["Home safe, no plan, then it comes", { hour: 1, page: "home-safe", before: (t) => { t.rule.plan = DOWN; } }, async (t) => { await t.there("load-failed"); await t.rest(); await t.hit("button", "Try again", () => { t.rule.plan = { wait: 300 }; }); await settle(t, "im-home"); }],
  ["Home safe, the contact changes", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.tap("contact-edit"); await t.there("contact-form"); await t.rest(); await t.tap("contact-save"); await t.there("contact-whatsapp"); await t.rest(); await t.tap("contact-edit"); await t.tap("contact-remove"); await t.rest(); }],
  ["Home safe, no internet, and back", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],

  // The moments of the check of 1 Jan 2027, as far as they are known.
  ["Home safe, sent", { hour: 3.5, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.tap("im-home"); await t.there("home-done"); await t.rest(); }],
  ["Home safe, sent, nobody saved", { hour: 3.5, page: "home-safe", contact: false }, async (t) => { await settle(t, "im-home"); await t.tap("im-home"); await t.there("home-done"); await t.rest(); }],
  ["Home safe, sent late", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); t.rule.home = { wait: 700 }; await t.tap("im-home"); await sleep(900); await t.rest(); }],
  ["Home safe, refused", { hour: 1, page: "home-safe", friend: true }, async (t) => { await settle(t, "im-home"); t.rule.home = { ...REFUSED, wait: 300 }; await t.tap("im-home"); await t.there("check-again"); await t.rest(); await t.tap("check-again"); await sleep(500); await t.rest(); }],
  ["Home safe, a wrong number, then a right one", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.tap("contact-edit"); await t.there("contact-form"); await t.type("contact-phone", "12"); await t.rest(); await t.tap("contact-save"); await sleep(300); await t.rest(); await t.mark("typing again"); await t.type("contact-phone", "0700000333"); await t.rest(); await t.tap("contact-save"); await t.there("contact-whatsapp"); await t.rest(); }],
  ["Home safe, somebody saved", { hour: 1, page: "home-safe", contact: false }, async (t) => { await settle(t, "contact-form"); await t.there("im-home"); await t.type("contact-phone", "0700000333"); await t.rest(); await t.tap("contact-save"); await t.there("contact-whatsapp"); await t.rest(); }],
  ["Home safe, the check is turned on, later, and off", { hour: 0.5, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.hit("switch", "Ask if I got home"); await t.there("check-times"); await t.rest(); await t.hit("button", "1 h later"); await t.rest(); await t.hit("switch", "Ask if I got home"); await t.rest(); }],
  ["Home safe, not yet", { hour: 3.5, page: "home-safe" }, async (t) => { await settle(t, "not-yet"); await t.tap("not-yet"); await sleep(400); await t.rest(); }],
  ["Home safe, said elsewhere, late", { hour: 3.5, page: "home-safe", before: (t) => { t.rule.night = { wait: 1800 }; t.night.as(ME).call("nightHomeSafe", { params: { planId: t.planId } }); } }, async (t) => { await t.there("im-home"); await t.there("home-done"); await t.rest(); }],
  ["Home safe, a copy, then the answer", { hour: 3.5, page: "home-safe", copy: (t) => { t.rule.plan = { wait: 2600 }; } }, async (t) => { await settle(t, "im-home"); await sleep(1500); await t.rest(); }],
  ["Home safe, called off", { hour: 1, page: "home-safe", status: "cancelled", before: (t) => { t.rule.plan = { wait: 1500 }; } }, async (t) => { await t.there("contact-whatsapp"); await t.there("home-settle"); await t.rest(); }],
  ["Home safe, the plan is no longer open", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("not open"); t.rule.plan = { fail: no(404, "not_found", "No such plan.") }; await t.page.getByText("This plan isn't open to you").waitFor({ timeout: 8000 }); await t.rest(); }],
  ["Home safe, 6am passes", { hour: 9.9, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("6am"); await t.shift(0.3 * H); await sleep(1300); await t.rest(); }],
  ["Home safe, a friend asked, late", { hour: 1, page: "home-safe", before: (t) => { t.rule.night = { wait: 1800 }; t.night.as(WANJIRU).call("nightAskHomeSafe", { params: { planId: t.planId } }); } }, async (t) => { await t.there("im-home"); await t.there("not-yet"); await t.rest(); }],
  ["Home safe, the planned end passes", { hour: 2.95, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("the end"); await t.shift(0.2 * H); await sleep(1300); await t.rest(); }],
  ["the place shuts while it is on", { hour: 0.5 }, async (t) => { await settle(t, "act-ride"); await t.mark("shut"); for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_temporarily"; await t.gone("act-ride"); await t.rest(); }],
  ["the place shuts, the day before, booked", { hour: -24, status: "locked", booked: true }, async (t) => { await settle(t, "act-ride"); await t.mark("shut"); for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_permanently"; await t.gone("act-ride"); await t.rest(); }],
  ["WhatsApp for Call, before the start", { hour: -3, status: "locked", place: { phone: null }, before: (t) => { t.rule.place = { wait: 1500 }; } }, async (t) => { await settle(t, "act-directions"); await t.there("act-whatsapp"); await t.rest(); }],
  ["not decided, slow", { hour: 1, open: true, before: (t) => { t.rule.plan = { wait: 2000 }; } }, async (t) => { await t.there("night-wait"); await t.there("night-not-decided"); await t.rest(); }],
  ["not decided, no answer, then it comes", { hour: 1, open: true, before: (t) => { t.rule.plan = DOWN; } }, async (t) => { await t.there("load-failed"); await t.rest(); t.rule.plan = { wait: 300 }; await t.tap("try-load-again"); await t.there("night-not-decided"); await t.rest(); }],
  ["not decided, then it is", { hour: -3, open: true }, async (t) => { await settle(t, "night-not-decided"); await t.mark("decided"); t.api.lock(t.planId); await t.there("act-directions"); await t.rest(); }],
  ["called off while it is on", { hour: 1 }, async (t) => { await settle(t); await t.mark("off"); t.api.plans.get(t.planId).status = "cancelled"; await t.gone("night-im-home"); await t.rest(); }],
  ["called off before the start", { hour: -3, status: "locked" }, async (t) => { await settle(t, "act-directions"); await t.mark("off"); t.api.plans.get(t.planId).status = "cancelled"; await t.gone("act-directions"); await t.rest(); }],
  ["the venue says yes", { hour: -3, asked: true }, async (t) => { await settle(t, "act-directions"); await t.mark("yes"); t.api.booked(t.planId, { placeId: PLACES[0].id, slot: new Date(Date.parse("2027-02-05T17:00:00.000Z")).toISOString() }); t.api.plans.get(t.planId).status = "booked"; await sleep(2500); await t.rest(); }],
  ["no internet before the start, and back", { hour: -3, status: "locked" }, async (t) => { await settle(t, "act-directions"); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],

  // A page that gets shorter while it is open.
  ["opened again while it is on", { hour: 1 }, async (t) => { await settle(t); await t.mark("open again"); t.api.plans.get(t.planId).status = UNDECIDED; await t.there("night-not-decided"); await t.rest(); }],
  ["opened again before the start", { hour: -3, status: "locked" }, async (t) => { await settle(t, "act-directions"); await t.mark("open again"); t.api.plans.get(t.planId).status = UNDECIDED; await t.there("night-not-decided"); await t.rest(); }],
  ["Home safe, home said elsewhere while it is open", { hour: 3.5, page: "home-safe", before: SAID }, async (t) => { await settle(t, "im-home"); await t.mark("said elsewhere"); t.hear(); await t.gone("im-home"); await t.rest(); }],

  // Twenty more.
  ["+ no internet before the start, and back, with motion", { hour: -1, status: "locked", motion: true }, async (t) => { await settle(t, "act-directions"); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(900); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(900); await t.rest(); }],
  ["+ no internet, then home", { hour: 3.5 }, async (t) => { await settle(t); await t.mark("offline"); await t.ctx.setOffline(true); t.rule.home = { fail: "network" }; await sleep(500); await t.rest(); await t.tap("night-im-home"); await t.there("night-tell-again"); await t.rest(); await t.mark("online"); t.rule.home = {}; await t.ctx.setOffline(false); await sleep(1500); await t.rest(); }],
  ["+ here, then home", { hour: 1 }, async (t) => { await settle(t); await t.tap("were-here"); await sleep(300); await t.rest(); await t.tap("night-im-home"); await t.there("night-home-done"); await t.rest(); }],
  ["+ home, with the night's own ask after it", { hour: 2 }, async (t) => { await settle(t); await t.tap("night-im-home"); await t.there("night-home-done"); await t.rest(); await t.tap("ask-crew-go"); await t.there("ask-note"); await t.rest(); }],
  ["+ the ask fails", { hour: 2 }, async (t) => { await settle(t); t.rule.ask = { fail: "network" }; await t.tap("ask-crew-go"); await t.there("ask-error"); await t.rest(); }],
  ["+ friends are here, late", { hour: 1, before: (t) => { t.rule.night = { wait: 1500 }; for (const who of [WANJIRU, OTIENO]) t.night.as(who).call("nightHere", { params: { planId: t.planId } }); } }, async (t) => { await settle(t); await t.there("here-list"); await t.rest(); }],
  ["+ who is here cannot be read, then it can", { hour: 1, before: (t) => { t.rule.night = DOWN; } }, async (t) => { await settle(t); await t.there("marks-error"); await t.rest(); t.rule.night = {}; await t.tap("marks-retry"); await t.gone("marks-error"); await t.rest(); }],
  ["+ the trip time is chosen", { hour: -0.9, status: "locked" }, async (t) => { await settle(t, "travel"); await t.hit("button", "90 min"); await t.rest(); await t.hit("button", "10 min"); await t.rest(); }],
  ["+ time to leave, booked, a friend", { hour: -0.9, status: "locked", booked: true, friend: true }, async (t) => { await settle(t, "act-directions"); await t.mark("leave"); await t.shift(0.3 * H); await t.there("leave-now-go"); await t.rest(); }],
  ["+ the night, no longer open", { hour: 1 }, async (t) => { await settle(t); await t.mark("not open"); t.rule.plan = { fail: no(404, "not_found", "No such plan.") }; await t.page.getByText("This plan isn't open to you").waitFor({ timeout: 8000 }); await t.rest(); }],
  ["+ nobody saved, home not sent", { hour: 3.5, contact: false }, async (t) => { await settle(t); t.rule.home = { fail: "network" }; await t.tap("night-im-home"); await t.there("night-tell-again"); await t.rest(); }],
  ["+ home not sent, then the place shuts", { hour: 1 }, async (t) => { await settle(t); t.rule.home = { fail: "network" }; await t.tap("night-im-home"); await t.there("night-tell-again"); await t.rest(); await t.mark("shut"); for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_temporarily"; await t.gone("act-ride"); await t.rest(); }],
  ["+ 6am passes, home said", { hour: 9.9, before: (t) => { t.night.as(ME).call("nightHomeSafe", { params: { planId: t.planId } }); } }, async (t) => { await settle(t, "night-home-done"); await t.mark("6am"); await t.shift(0.3 * H); await t.there("take-prompt"); await t.rest(); }],
  ["+ the planned end passes", { hour: 2.95 }, async (t) => { await settle(t); await t.mark("the end"); await t.shift(0.2 * H); await sleep(1300); await t.rest(); }],
  ["+ the calendar, while it is on", { hour: 1 }, async (t) => { await settle(t); await t.tap("act-calendar"); await sleep(400); await t.rest(); }],
  ["+ Home safe, no internet with the form open, and back", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.tap("contact-edit"); await t.there("contact-form"); await t.rest(); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],
  ["+ Home safe, the check is on, then home", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.hit("switch", "Ask if I got home"); await t.there("check-times"); await t.rest(); await t.tap("im-home"); await t.there("home-done"); await t.rest(); }],
  ["+ Home safe, before the start, no internet, and back", { hour: -3, status: "locked", page: "home-safe" }, async (t) => { await settle(t, "home-settle"); await t.mark("offline"); await t.ctx.setOffline(true); await sleep(700); await t.rest(); await t.mark("online"); await t.ctx.setOffline(false); await sleep(700); await t.rest(); }],
  ["+ Home safe, called off while open", { hour: 1, page: "home-safe" }, async (t) => { await settle(t, "im-home"); await t.mark("off"); t.api.plans.get(t.planId).status = "cancelled"; await t.gone("im-home"); await t.rest(); }],
  ["+ Home safe, not sent, with no internet, with motion", { hour: 3.5, page: "home-safe", motion: true }, async (t) => { await settle(t, "im-home"); await t.mark("offline"); await t.ctx.setOffline(true); t.rule.home = { fail: "network" }; await sleep(900); await t.rest(); await t.tap("im-home"); await t.there("home-done"); await sleep(400); await t.rest(); await t.mark("online"); t.rule.home = {}; await t.ctx.setOffline(false); await sleep(1500); await t.rest(); }],
];

/** Where each way stands, at rest: for the table against another build. */
const PLACES_AT = [-24, -3, -1, -0.5].flatMap((hour) => [["locked", {}], ["locked, booked", { booked: true }], ["booked, friend", { booked: true, friend: true }], ["friend", { friend: true }], ["somebody there", { status: "happened" }], ["walk-in place", { place: { bookingMethod: "walk_in" } }], ["walk-in place, friend", { friend: true, place: { bookingMethod: "walk_in" } }], ["not confirmed", { asked: true }], ["not confirmed, friend", { asked: true, friend: true }]].map(([n, o]) => [`${hour} h, ${n}`, { hour, status: "locked", ...o }, (t) => settle(t, "act-directions")]))
  .concat([0.2, 3.5, 14].flatMap((hour) => [[`${hour} h`, { hour }, (t) => settle(t, "act-directions")], [`${hour} h, Home safe`, { hour, page: "home-safe" }, (t) => settle(t, "call-999")],
    // Said on Home safe, then back on the night page: so it can be asked of an older build too.
    ...[["not sent", { fail: "network" }], ["refused", REFUSED], ["sent", {}]].map(([n, home]) => [`${hour} h, home ${n}`, { hour, page: "home-safe" }, async (t) => { await settle(t, "im-home"); t.rule.home = home; await t.tap("im-home"); await t.there("home-done"); await t.rest(); await t.page.goto(t.page.url().replace("home-safe", "directions"), { waitUntil: "commit" }); await settle(t, "go-home-safe"); await sleep(1000); await t.rest(); }]),
    // A day later nobody is asked whether they are here.
    ...(hour > 12 ? [] : [["not sent", { fail: "network" }], ["sent", {}]]).map(([n, here]) => [`${hour} h, here ${n}`, { hour, status: "locked" }, async (t) => { await settle(t, "were-here"); t.rule.here = here; await t.tap("were-here"); await sleep(500); await t.rest(); }]),
    ...[["not sent", { fail: "network" }], ["sent", {}]].map(([n, home]) => [`${hour} h, Home safe ${n}`, { hour, page: "home-safe" }, async (t) => { await settle(t, "im-home"); t.rule.home = home; await t.tap("im-home"); await t.there("home-done"); await sleep(300); await t.rest(); }]),
    [`${hour} h, the place is shut`, { hour, before: (t) => { for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_temporarily"; } }, (t) => settle(t, "act-directions")],
    [`${hour} h, WhatsApp only`, { hour, place: { phone: null } }, (t) => settle(t, "act-directions")],
    [`${hour} h, called off`, { hour, status: "cancelled" }, (t) => settle(t, "night-card")],
    [`${hour} h, not decided`, { hour, open: true }, (t) => settle(t, "night-not-decided")],
    [`${hour} h, no answer`, { hour, before: (t) => { t.rule.plan = DOWN; } }, async (t) => { await t.there("load-failed"); await t.rest(); }],
  ]));

/**
 * `--touch`: the moments that went wrong before, with a real finger in the browser. One touch a page: on a thing as it
 * stood before the change, at one of its five points, that long after the change. What the browser then clicks counts.
 * Each: the moment, what is aimed at, in which windows, the steps up to the change, and the change.
 */
const sizes = (list, view = "top") => list.map(([width, big]) => ({ width, big, view }));
const toForm = async (t) => { await settle(t, "im-home"); await t.tap("contact-edit"); await t.type("contact-phone", "12"); await t.rest(); };
const inSight = (id) => async (t) => { await settle(t, "im-home"); await t.toSight(id); };
const TOUCHES = [
  ["1, home said", { hour: 3.5, page: "home-safe" }, "home-ride-uber", sizes([[320, false], [393, true]], "end"), inSight("home-ride-uber"), (t) => t.tap("im-home")],
  ["1, home said, a double tap", { hour: 3.5, page: "home-safe" }, "im-home", sizes([[320, false], [393, true]], "end"), (t) => settle(t, "im-home"), (t, pt) => t.page.touchscreen.tap(...pt)],
  ["2, home said, the contact", { hour: 3.5, page: "home-safe" }, "contact-edit", sizes([[320, true], [393, true]]), (t) => settle(t, "im-home"), (t) => t.click("im-home")],
  ["3, a wrong number", { hour: 1, page: "home-safe" }, "home-ride-uber", sizes([[393, true], [430, true]]), toForm, (t) => t.click("contact-save")],
  ["4, the place shuts", { hour: 1 }, "act-ride", sizes([[393, false], [320, true]]), (t) => settle(t, "act-ride"), async (t) => { for (const p of t.api.plans.get(t.planId).pitches) p.shut = "closed_temporarily"; await t.gone("act-ride"); }],
  ["4, WhatsApp for Call", { hour: 1, place: { phone: null }, before: (t) => { t.rule.place = { wait: 2500 }; } }, "act-ride", sizes([[320, true]]), (t) => t.there("act-ride"), (t) => t.there("act-whatsapp")],
  ["5, not decided", { hour: 1, open: true, before: (t) => { t.rule.plan = { wait: 2500 }; } }, "go-home-safe", sizes([[320, true], [393, true], [430, true]]), (t) => t.there("go-home-safe"), (t) => t.there("night-not-decided")],
  ...[1, -3].map((hour) => [`6, Home safe opens${hour < 0 ? " before the start" : ""}, a double tap`, { hour, status: hour < 0 ? "locked" : "happened" }, "go-home-safe", sizes([[320, false], [320, true], [393, false], [393, true], [430, false], [430, true]]), async (t) => { await settle(t, "go-home-safe"); await t.toSight("go-home-safe"); await sleep(1200); }, (t, pt) => t.page.touchscreen.tap(...pt)]),
];
async function touches(browser, origin) {
  const only = arg("only");
  const list = TOUCHES.filter(([n]) => !only || n.includes(only)).flatMap((m) => m[3].flatMap((size) => [100, 250, 500, 750, 900].flatMap((ms) => [0, 1, 2, 3, 4].map((k) => ({ m, size, ms, k })))));
  let done = 0, wrong = 0, failed = 0, unseen = 0, late = 0;
  const one = async () => {
    for (let j = list.shift(); j; j = list.shift()) {
      const [name, o, id, , ready, change] = j.m;
      const label = `${name}, ${j.size.width}${j.size.big ? ", double" : ""}, point ${j.k + 1}, ${j.ms} ms`;
      let t;
      try {
        t = await scene(browser, origin, { ...o, ...j.size });
        await ready(t);
        const pt = await t.page.evaluate(([x, k]) => window.__aim.point(x, k), [id, j.k]);
        if (!pt) { unseen += 1; continue; }
        await change(t, pt);
        await t.page.evaluate(() => { window.__clicks = []; });
        await sleep(j.ms);
        await t.page.touchscreen.tap(...pt);
        await sleep(150);
        const hits = (await t.page.evaluate(() => window.__clicks)).filter((x) => x.id !== id);
        // The finger itself came down when the second was over: not the touch it was meant to be.
        if (hits.some((x) => x.after > 1000)) { late += 1; continue; }
        const hit = hits.map((x) => x.id);
        done += 1;
        if (hit.length) { wrong += 1; console.log(`WRONG ${label}: a touch on ${id} opens ${hit}`); }
      } catch (e) { failed += 1; console.log(`FAILED ${label}: ${String(e.message).split("\n")[0]}`); } finally { await t?.ctx.close().catch(() => undefined); }
    }
  };
  await Promise.all(Array.from({ length: Number(arg("jobs") ?? cpus().length * 2) }, one));
  console.log(`${done} touches: ${wrong} open something else; ${unseen} points were out of sight; ${late} came too late to count; ${failed} failed`);
  return wrong || failed;
}

/**
 * `--scroll`: a real finger scrolls down the page, by a third, by two thirds and to its end. Then the page gets shorter
 * by itself. A word and a way to help (or the first words) must be in view from then on, and a touch where a button stood
 * before must open that button or nothing.
 * Each: the moment, the page, what has to stand first, the change, and how it is known to have come.
 */
const turn = (status) => (t) => { t.api.plans.get(t.planId).status = status; };
const SCROLLS = [
  ["called off", { hour: 1 }, "night-im-home", turn("cancelled"), (t) => t.gone("night-im-home")],
  ["opened again", { hour: 1 }, "night-im-home", turn(UNDECIDED), (t) => t.there("night-not-decided")],
  ["called off, before the start", { hour: -3, status: "locked" }, "act-directions", turn("cancelled"), (t) => t.gone("act-directions")],
  ["opened again, before the start", { hour: -3, status: "locked" }, "act-directions", turn(UNDECIDED), (t) => t.there("night-not-decided")],
  ["called off, then on again", { hour: 1, status: "cancelled" }, "night-card", turn("happened"), (t) => t.there("night-im-home")],
  ["Home safe, home said elsewhere", { hour: 3.5, page: "home-safe", before: SAID }, "im-home", (t) => t.hear(), (t) => t.gone("im-home")],
  ["Home safe, called off", { hour: 1, page: "home-safe" }, "im-home", turn("cancelled"), (t) => t.gone("im-home")],
  ["Home safe, opened again", { hour: 1, page: "home-safe" }, "im-home", turn(UNDECIDED), (t) => t.gone("im-home")],
  ["Home safe, no longer open", { hour: 1, page: "home-safe" }, "im-home", (t) => { t.rule.plan = { fail: no(404, "not_found", "No such plan.") }; }, (t) => t.gone("im-home")],
];
async function scrolls(browser, origin) {
  const name = arg("only");
  const list = SCROLLS.filter(([n]) => !name || n.includes(name)).flatMap((m) => [320, 393, 430].flatMap((width) => [false, true].flatMap((big) => [1 / 3, 2 / 3, 1].map((deep) => ({ m, width, big, deep })))));
  const sum = { runs: 0, empty: 0, gone: 0, touches: 0, wrong: 0, failed: 0, late: 0 };
  const one = async () => {
    for (let j = list.shift(); j; j = list.shift()) {
      const [n, o, first, change, came] = j.m;
      const label = `${n}, ${j.width}${j.big ? ", double" : ""}, scrolled ${Math.round(j.deep * 100)}%`;
      let t;
      try {
        t = await scene(browser, origin, { ...o, width: j.width, big: j.big });
        await settle(t, first);
        const cdp = await t.ctx.newCDPSession(t.page);
        const room = await t.page.evaluate(() => { const e = window.__aim.scroller(); return e.scrollHeight - e.clientHeight; });
        // In strokes that fit in the window. The finger rests before it lifts, so the page does not run on.
        const stroke = Math.round(HIGH[j.width] * 0.6);
        const x = Math.round(j.width / 2), from = Math.round(HIGH[j.width] * 0.85);
        const finger = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
        for (let left = Math.round(room * j.deep); left > 0; left -= stroke) {
          // The browser takes the first 15 or so as a tap that trembles.
          const by = Math.min(left, stroke) + 16;
          await finger("touchStart", from);
          for (let k = 1; k <= 8; k += 1) { await finger("touchMove", from - (by * k) / 8); await sleep(16); }
          await sleep(120);
          await finger("touchEnd");
        }
        await sleep(1300);
        const before = await t.page.evaluate(() => { window.__aim.over(); return { at: window.__aim.scroller().scrollTop, boxes: window.__aim.boxes(), sight: window.__aim.sight() }; });
        if (room > 60 && before.at < 10) throw new Error(`the finger did not scroll: ${before.at} of ${room}`);
        await change(t);
        await came(t);
        const t0 = Date.now();
        // Touches in the second after it, each where a button stood before.
        const aims = before.boxes.filter((b) => b.y >= b.shown[0] && b.y + b.h <= b.shown[1]);
        await t.page.evaluate(() => { window.__clicks = []; });
        for (let k = 0; k < aims.length && Date.now() - t0 < 700; k += 1) {
          const b = aims[k];
          await t.page.touchscreen.tap(b.x + b.w / 2, b.y + b.h / 2);
          await sleep(60);
          const hits = await t.page.evaluate(() => window.__clicks.splice(0));
          if (hits.some((h) => h.after > 1000)) { sum.late += 1; continue; }
          sum.touches += 1;
          const other = hits.filter((h) => h.id !== b.id);
          if (other.length) { sum.wrong += 1; console.log(`WRONG ${label}: a touch on ${b.id} opens ${other.map((h) => h.id)}`); }
          if (hits.length) break;
        }
        for (const ms of [800, 1500]) {
          await sleep(Math.max(0, t0 + ms - Date.now()));
          // A touch may have opened another page; then there is nothing to ask of this one.
          if (!t.page.url().endsWith(o.page ?? "directions")) break;
          const s = await t.page.evaluate(() => window.__aim.sight());
          if (!s.words) { sum.empty += 1; console.log(`EMPTY ${label}: no word in view after ${ms} ms`); }
          if (before.sight.ways.length && !s.ways.length && !s.first) { sum.gone += 1; console.log(`GONE  ${label}: no way to help in view after ${ms} ms`); }
        }
        if (SHOTS) await t.page.screenshot({ path: resolve(SHOTS, `${label.replace(/[^\w.-]+/g, "-")}.png`) });
        sum.runs += 1;
      } catch (e) { sum.failed += 1; console.log(`FAILED ${label}: ${String(e.message).split("\n")[0]}`); } finally { await t?.ctx.close().catch(() => undefined); }
    }
  };
  await Promise.all(Array.from({ length: Number(arg("jobs") ?? cpus().length * 2) }, one));
  console.log(`${sum.runs} pages scrolled by a finger: ${sum.empty} without a word in view; ${sum.gone} without the way to help that was there; ${sum.touches} touches: ${sum.wrong} open something else; ${sum.late} came too late to count; ${sum.failed} failed`);
  return sum.empty || sum.gone || sum.wrong || sum.failed;
}

const only = arg("only");
/** "1/2": every second scene, to run two at once. */
const [part, parts] = (arg("part") ?? "1/1").split("/").map(Number);
const jobs = (TOPS ? PLACES_AT : SCENES).filter(([n], i) => (!only || n.includes(only)) && i % parts === part - 1).flatMap((s) => [320, 393, 430].flatMap((width) => [false, true].flatMap((big) => (TOPS ? ["top"] : ["top", "end"]).map((view) => ({ s, width, big, view })))));
if (!existsSync(resolve(DIST, "index.html"))) throw new Error(`No web build at ${DIST}.`);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const server = await startServer({ port: PORT, dist: DIST, getWorld: () => null });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined) });
const all = { wrong: 0, held: 0, empty: 0, gone: 0, sights: 0, grown: 0, brief: 0, presses: 0, late: 0, moves: 0, failed: 0 };
const tops = {};
const worker = async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [name, o, go] = j.s;
    const label = `${name}, ${j.width}${j.big ? ", double" : ""}${j.view === "end" ? ", end" : ""}`;
    let t;
    try {
      t = await scene(browser, server.origin, { ...o, width: j.width, big: j.big, view: j.view, tall: TOPS });
      await go(t);
      if (TOPS) tops[label] = await t.tops();
      if (SHOTS) await t.page.screenshot({ path: resolve(SHOTS, `${label.replace(/[^\w.-]+/g, "-")}.png`) });
      const r = await t.close();
      all.presses += r.presses; all.sights += r.sights; all.grown += r.grown; all.brief += r.brief; all.late += r.late; all.moves += r.moves;
      for (const k of ["wrong", "held", "empty", "gone"]) { const list = [...new Set(r[k])]; all[k] += r[k].length; if (list.length) console.log(`${k.toUpperCase().padEnd(5)} ${label}\n    ${list.slice(0, 8).join("\n    ")}${list.length > 8 ? `\n    and ${list.length - 8} more` : ""}`); }
      if (r.errors.length) { all.failed += 1; console.log(`PAGE ERROR ${label}: ${r.errors[0]}`); }
    } catch (e) {
      all.failed += 1;
      console.log(`FAILED ${label}: ${String(e.message).split("\n")[0]}`);
      if (SHOTS) await t?.page.screenshot({ path: resolve(SHOTS, `failed-${label.replace(/[^\w.-]+/g, "-")}.png`) }).catch(() => undefined);
      await t?.ctx.close().catch(() => undefined);
    }
  }
};
let touched = 0;
try {
  if (process.argv.includes("--touch")) touched = await touches(browser, server.origin);
  else if (process.argv.includes("--scroll")) touched = await scrolls(browser, server.origin);
  else await Promise.all(Array.from({ length: Number(arg("jobs") ?? Math.max(2, cpus().length * 2)) }, worker));
} finally {
  await browser.close();
  await server.close();
}
if (TOPS) console.log(JSON.stringify(tops));
else if (!process.argv.includes("--touch") && !process.argv.includes("--scroll")) console.log(`${all.presses} presses after ${all.moves} changes: ${all.wrong} open something else; ${all.held} on a way that did not move got no answer; ${all.failed} scenes failed; ${all.late} looks came too late to count; ${all.brief} where the thing had stood for less than 50 ms\n${all.sights} times asked what is in view: ${all.empty} without a word; ${all.gone} without the way to help that was there; ${all.grown} where a page that grew pushed it down`);
process.exit(touched || all.wrong || all.held || all.empty || all.gone || all.failed ? 1 : 0);

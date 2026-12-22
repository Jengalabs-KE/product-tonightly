/**
 * Films one screen, frame by frame. The page's clock is stopped and moved on by hand, one thirtieth
 * of a second at a time, and a picture is taken after each step. So the app's own movement (sheets,
 * presses, scrolling) comes out smooth on any computer, and waits for the server are never on film.
 *
 * A clip is a folder of pictures plus clip.json: which picture each frame shows, where the finger is,
 * and the named moments ("marks") the edit in videos.mjs cuts on.
 */
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const FPS = 30;
export const VIEW = { width: 393, height: 760 };
const SCALE = 3;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Text that must never be readable on film: the plan link, and any phone or M-Pesa number. */
const COVER = "(https?:\\/\\/)?plansy\\.example\\S*|\\+?254[\\d ]{6,}\\d|\\b0[\\d ]{8,}\\d\\b";

/** Puts a plain bar over every match on screen. Runs in the page, before each picture. */
function coverText(source) {
  for (const old of document.querySelectorAll("[data-film-cover]")) old.remove();
  const re = new RegExp(source, "g");
  const range = document.createRange();
  // A bar never reaches past the list its text scrolls in.
  const add = (box, bg, el) => {
    const r = { left: box.left, top: box.top, width: box.width, height: box.height };
    for (let p = el; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) {
      const c = p.getBoundingClientRect();
      const top = Math.max(r.top, c.top);
      r.height = Math.min(r.top + r.height, c.bottom + 6) - top;
      r.top = top;
    }
    if (r.height <= 3) return;
    const d = document.createElement("div");
    d.dataset.filmCover = "1";
    d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;border-radius:6px;background:${bg};left:${r.left - 1}px;top:${r.top - 1}px;width:${r.width + 2}px;height:${r.height + 3}px`;
    document.documentElement.append(d);
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (const m of (n.nodeValue ?? "").matchAll(re)) {
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      for (const r of range.getClientRects()) if (r.width > 1) add(r, "#C9CDD6", n.parentElement);
    }
  }
  for (const i of document.querySelectorAll("input")) if (new RegExp(source).test(i.value || i.placeholder)) {
    const r = i.getBoundingClientRect();
    add({ left: r.left - 2, top: r.top + r.height / 2 - 13, width: 170, height: 26 }, "#C9CDD6", i);
  }
}

export class Film {
  /** @param {{ cropTop?: number }} o  cropTop: leaves out the top of the page (the assistant's button). */
  constructor(page, dir, { cropTop = 0 } = {}) {
    Object.assign(this, { page, dir, cropTop, frames: [], marks: {}, seen: new Map(), at: [330, 700], finger: false, down: false, last: null });
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }

  mark(name) { this.marks[name] = this.frames.length; }

  async shoot() {
    await this.page.evaluate(coverText, COVER);
    const jpg = await this.page.screenshot({ type: "jpeg", quality: 95, scale: "device", animations: "allow", caret: "initial", clip: { x: 0, y: this.cropTop, ...VIEW } });
    const key = createHash("sha1").update(jpg).digest("hex");
    if (!this.seen.has(key)) {
      const f = `${String(this.seen.size).padStart(4, "0")}.jpg`;
      this.seen.set(key, f);
      writeFileSync(join(this.dir, f), jpg);
    }
    this.last = this.seen.get(key);
  }

  push() {
    this.frames.push({ f: this.last, p: this.finger ? [Math.round(this.at[0] * 10) / 10, Math.round((this.at[1] - this.cropTop) * 10) / 10, this.down ? 1 : 0, this.stay ? 1 : 0] : null });
  }

  /** Moves the page's own time on by one frame. */
  async step() {
    await this.page.clock.runFor(1000 / FPS);
    await this.page.evaluate((ms) => {
      for (const a of document.getAnimations()) { if (a.playState !== "finished") { a.pause(); a.currentTime = Number(a.currentTime ?? 0) + ms; const e = a.effect?.getComputedTiming().endTime; if (Number.isFinite(e) && a.currentTime >= e) a.finish(); } }
    }, 1000 / FPS);
  }

  /** Lets the app run and the server answer, off film, until this is on screen. */
  async ready(target, ms = 15000) {
    const until = Date.now() + ms;
    const loc = typeof target === "string" ? this.page.getByTestId(target).first() : target;
    for (;;) {
      await this.page.clock.runFor(50);
      if (await loc.isVisible().catch(() => false)) return loc;
      if (Date.now() > until) throw new Error(`never on screen: ${target}`);
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  /** Off film: lets everything finish moving and loading. */
  async calm(ms = 1500) {
    for (let t = 0; t < ms; t += 100) { await this.page.clock.runFor(100); await new Promise((r) => setTimeout(r, 15)); }
    await this.page.evaluate(() => { for (const a of document.getAnimations()) try { a.finish(); } catch { /* endless ones */ } });
    await this.page.evaluate(() => document.fonts.ready.then(() => true));
  }

  async hold(sec) {
    await this.shoot();
    for (let i = 0; i < Math.round(sec * FPS); i++) this.push();
  }

  /** The app moves by itself for this long. */
  async run(sec) {
    for (let i = 0; i < Math.round(sec * FPS); i++) { await this.step(); await this.shoot(); this.push(); }
  }

  async moveTo(x, y, sec = 0.5) {
    if (!this.last) await this.shoot();
    this.finger = true;
    const [x0, y0] = this.at;
    const n = Math.max(1, Math.round(sec * FPS));
    for (let i = 1; i <= n; i++) { const k = ease(i / n); this.at = [x0 + (x - x0) * k, y0 + (y - y0) * k]; this.push(); }
  }

  async centre(target) {
    const loc = typeof target === "string" ? this.page.getByTestId(target).first() : target;
    const b = await loc.boundingBox();
    if (!b) throw new Error(`not on screen: ${target}`);
    return [b.x + b.width / 2, b.y + b.height / 2];
  }

  /** Where a finger goes: low on the button and, on a wide one, to the right, so its words stay readable. */
  async spot(target) {
    const loc = typeof target === "string" ? this.page.getByTestId(target).first() : target;
    const b = await loc.boundingBox();
    if (!b) throw new Error(`not on screen: ${target}`);
    return [b.x + b.width * (b.width > 180 ? 0.86 : 0.72), b.y + b.height * (b.width > 180 ? 0.62 : 0.82)];
  }

  /** How far to scroll so this sits just above the top of the picture (or `gap` points past it). */
  async below(target, gap = 0) {
    const loc = typeof target === "string" ? this.page.getByTestId(target).first() : target;
    return Math.round((await loc.boundingBox()).y - this.cropTop + gap);
  }

  /** Points at something without pressing it. `stay`: the finger rests there; otherwise it lifts after a moment. */
  async point(target, sec = 0.5, { stay = false } = {}) { this.stay = stay; await this.moveTo(...(await this.spot(target)), sec); }

  /** Moves the finger there, presses, and films what the app does next. */
  async tap(target, { move = 0.5, after = 0.6, until } = {}) {
    await this.point(target, move);
    await this.page.mouse.move(...this.at);
    await this.page.mouse.down();
    this.down = true;
    await this.run(0.1);
    await this.page.mouse.up();
    this.down = false;
    if (until) await this.ready(until);
    await this.run(after);
  }

  /** Scrolls the page or the list under the finger, with the finger dragging it. */
  async scroll(dy, sec = 0.9, x = 330) {
    const box = await this.page.evaluateHandle((d) => {
      const all = [document.scrollingElement, ...document.querySelectorAll("*")].filter((e) => {
        if (!e || e.scrollHeight <= e.clientHeight + 2 || e.clientHeight < 200) return false;
        const o = getComputedStyle(e).overflowY;
        const r = e.getBoundingClientRect();
        return (e === document.scrollingElement || o === "auto" || o === "scroll") && r.width > 200 && (e === document.scrollingElement || (r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0));
      });
      const can = all.filter((e) => (d > 0 ? e.scrollTop < e.scrollHeight - e.clientHeight - 1 : e.scrollTop > 0));
      return can.at(-1) ?? document.scrollingElement;
    }, dy);
    const from = await box.evaluate((e) => e.scrollTop);
    const mid = this.cropTop + VIEW.height * 0.55;
    const reach = Math.min(Math.abs(dy), 300) * Math.sign(dy);
    if (this.finger) await this.moveTo(x, mid + reach / 2, 0.3);
    else this.at = [x, mid + reach / 2];
    this.finger = true;
    this.down = true;
    const n = Math.round(sec * FPS);
    for (let i = 1; i <= n; i++) {
      const k = ease(i / n);
      await box.evaluate((e, y) => { e.scrollTop = y; }, from + dy * k);
      this.at = [x, mid + reach / 2 - reach * k];
      await this.shoot();
      this.push();
    }
    this.down = false;
    this.finger = false;
  }

  /** Types as a person would, one key at a time. */
  async type(text, sec = 0.9) {
    for (const ch of text) { await this.page.keyboard.type(ch); await this.run(sec / text.length); }
  }

  /** Drags the card under the finger sideways and lets go. */
  async swipe(target, dx, { sec = 0.5, after = 0.5, until } = {}) {
    const [cx, y] = await this.centre(target);
    const x = cx - dx / 2;
    await this.moveTo(x, y, 0.35);
    // A real touch: a mouse drag would select the words on the card instead of moving it.
    const cdp = await this.page.context().newCDPSession(this.page);
    const touch = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: this.at[0], y: this.at[1] }] });
    await touch("touchStart");
    this.down = true;
    const n = Math.round(sec * FPS);
    for (let i = 1; i <= n; i++) {
      this.at = [x + dx * ease(i / n), y + 14 * ease(i / n)];
      await touch("touchMove");
      await this.step();
      await this.shoot();
      this.push();
    }
    await touch("touchEnd");
    this.down = false;
    if (until) await this.ready(until);
    await this.run(after);
  }

  save() {
    this.mark("end");
    writeFileSync(join(this.dir, "clip.json"), JSON.stringify({ fps: FPS, width: VIEW.width, height: VIEW.height, scale: SCALE, marks: this.marks, frames: this.frames }));
    return this.frames.length;
  }
}

/** A phone browser with its clock stopped at `now`. `person` is signed in the way the app keeps it. */
export async function openPhone(browser, { person = null, now, cropTop = 0, allowed }) {
  const ctx = await browser.newContext({
    viewport: { width: VIEW.width, height: VIEW.height + cropTop }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true, colorScheme: "light",
    timezoneId: "Africa/Nairobi", locale: "en-GB", serviceWorkers: "block",
  });
  const skew = now.getTime() - Date.now();
  const stopped = [];
  // Nothing may leave this computer: no maps, no chat apps, no fonts from elsewhere.
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (!allowed.includes(url.origin) && !["data:", "blob:"].includes(url.protocol)) { stopped.push(url.origin); return route.abort(); }
    // The sign-in lasts by the server's clock; the page's clock runs weeks ahead of it.
    if (url.pathname.includes("/auth/") && route.request().method() === "POST") {
      const res = await route.fetch();
      const body = await res.json().catch(() => null);
      if (body) for (const k of ["expiresAt", "sessionEndsAt"]) if (body[k]) body[k] = new Date(Date.parse(body[k]) + skew).toISOString();
      return route.fulfill({ response: res, json: body });
    }
    return route.continue();
  });
  await ctx.addInitScript(({ saved }) => {
    if (saved && !localStorage.getItem("tonightly.session")) {
      localStorage.setItem("tonightly.session", saved);
      localStorage.setItem("tonightly.first-open-seen", "1");
    }
    // expo/fetch on the web calls the page's fetch as another object's method, which browsers refuse.
    const f = window.fetch;
    window.fetch = function (...a) { return f.apply(window, a); };
    // No other app is ever opened from here.
    window.open = () => null;
    addEventListener("DOMContentLoaded", () => {
      const s = document.createElement("style");
      s.textContent = "::-webkit-scrollbar{display:none}*{scrollbar-width:none!important;caret-color:transparent!important;outline:none!important;-webkit-tap-highlight-color:transparent}";
      document.head.append(s);
    });
  }, { saved: person ? JSON.stringify(person.saved) : null });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  return { page, ctx, errors, stopped };
}

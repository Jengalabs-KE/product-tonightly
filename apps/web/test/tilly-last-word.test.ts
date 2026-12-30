// The person's last word about Tilly is the only judge (src/consumer/me/tillyAnswer.ts). Random days of one made-up person:
// three tabs in two browsers (two of them share one), answers and questions in any order, page loads in the middle, and
// saves that are slow, lost on the way there or on the way back, or land after the page has given up on them. The code is
// the real one, once for each tab. The clock is made up too, so a day takes a moment.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import * as consentFlow from "../src/consumer/me/consentFlow";

type Code = typeof import("../src/consumer/me/tillyAnswer");
const ME = "u-made-up";
const CODE = ts.transpileModule(readFileSync(resolve(import.meta.dirname, "../src/consumer/me/tillyAnswer.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const real = createRequire(import.meta.url);

/** Numbers that look random and are the same for the same round, so a wrong round can be played again. */
function dice(seed: number) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A made-up clock: what is due is done in order, and everything that follows from it before the next. */
class Clock {
  now = 1_800_000_000_000;
  private due: Array<{ at: number; n: number; go: () => void }> = [];
  private n = 0;
  in(ms: number, go: () => void) {
    const it = { at: this.now + Math.ceil(ms), n: this.n++, go };
    this.due.push(it);
    return it;
  }
  drop(it: unknown) { this.due = this.due.filter((d) => d !== it); }
  async run(ms: number) {
    const end = this.now + ms;
    for (;;) {
      await new Promise((r) => setImmediate(r));
      const next = this.due.filter((d) => d.at <= end).sort((a, b) => a.at - b.at || a.n - b.n)[0];
      if (!next) break;
      this.drop(next);
      this.now = next.at;
      next.go();
    }
    this.now = Math.ceil(end);
  }
}

type Row = { type: "ai_assistant"; granted: boolean; wordingVersion: string; surface: string; at: string };
type Said = { yes: boolean; at: number; device: number; landed: number };

class Day {
  clock = new Clock();
  rows: Row[] = [];
  /** Everything the person said, in the order they said it. */
  said: Said[] = [];
  /** The account's yes of this moment is of this answer. */
  held: Said | null = null;
  out = 0;
  wrong: string[] = [];
  /** A yes and another device's no crossed while the yes was saved in time: only the server could tell their order. */
  crossed = 0;
  /** The account already held a no as the question came: the API reads nothing then (apps/api/src/modules/ask/said-no.ts). */
  stopped = 0;
  late = 0;
  log: string[] = [];
  constructor(readonly roll: () => number, readonly locks: boolean) {}
  last() { return this.said.at(-1); }
  /** `by`: the yes it goes out on. */
  sent(from: number, by = this.held) {
    this.out++;
    const last = this.last();
    if (!last || last.yes) return;
    if (from !== last.device) {
      // Before it is saved no other device can know it.
      if (!last.landed) return;
      if (!this.held) return void this.stopped++;
      const yes = by;
      if (yes && yes.device === from && yes.at < last.at && yes.landed - yes.at < 15_000) return void this.crossed++;
      // A browser that said both puts the account right as soon as it sees it.
      if (yes && yes.device === last.device) return void this.late++;
    }
    this.wrong.push(`question from ${from} after a no on ${last.device}`);
  }
}

class Browser {
  kept = new Map<string, string>();
  tabs: Tab[] = [];
  private lock: Array<{ tab: Tab; go: () => void }> = [];
  constructor(readonly day: Day, readonly n: number, tabs: number) { for (let i = 0; i < tabs; i++) this.tabs.push(new Tab(this, i)); }
  storage(tab: () => Tab) {
    const set = (key: string, v: string | null) => {
      const oldValue = this.kept.get(key) ?? null;
      if (v === null) this.kept.delete(key); else this.kept.set(key, v);
      for (const other of this.tabs) if (other !== tab() && v !== oldValue) this.day.clock.in(this.day.roll() * 3, () => other.storage({ key, oldValue, newValue: v }));
    };
    return { getItem: (k: string) => this.kept.get(k) ?? null, setItem: (k: string, v: string) => set(k, String(v)), removeItem: (k: string) => set(k, null) };
  }
  /** One holder at a time, in the order they asked. A page that goes lets go. */
  request(tab: Tab, work: () => Promise<unknown>) {
    return new Promise((ok, no) => {
      const mine = { tab, go: () => { void work().then(ok, no).finally(() => this.leave(mine)); } };
      this.lock.push(mine);
      if (this.lock.length === 1) queueMicrotask(mine.go);
    });
  }
  private leave(one: { tab: Tab; go: () => void }) {
    const first = this.lock[0] === one;
    this.lock = this.lock.filter((l) => l !== one);
    if (first) this.lock[0]?.go();
  }
  gone(tab: Tab) { for (const l of this.lock.filter((l) => l.tab === tab)) this.leave(l); }
}

/** A tab as it is between two page loads: what comes after it is gone is heard by nobody. */
class Tab {
  code!: Code;
  private life = 0;
  private hear = new Set<(e: unknown) => void>();
  private noes = 0;
  constructor(readonly browser: Browser, readonly n: number) { this.load(); }
  load() {
    this.browser.gone?.(this);
    const life = ++this.life;
    this.hear = new Set();
    const { day } = this.browser;
    const alive = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { if (life === this.life) f(...a); };
    const window = { addEventListener: (_: string, f: (e: unknown) => void) => this.hear.add(f), removeEventListener: (_: string, f: (e: unknown) => void) => this.hear.delete(f) };
    const navigator = day.locks ? { locks: { request: (_: string, work: () => Promise<unknown>) => this.browser.request(this, work) } } : {};
    class Now extends Date { static now() { return day.clock.now; } }
    const exports = {};
    new Function("exports", "require", "localStorage", "navigator", "window", "setTimeout", "clearTimeout", "Date", CODE)(
      exports, (name: string) => name.endsWith("consentFlow") ? consentFlow : real(name), this.browser.storage(() => this), navigator, window,
      (f: () => void, ms = 0) => day.clock.in(ms, alive(f)), (t: unknown) => day.clock.drop(t), Now,
    );
    this.code = exports as Code;
    this.api = { call: (name: string, req?: { body: Omit<Row, "at"> }) => new Promise((ok, no) => {
      const { roll, clock } = day;
      const slow = () => { const r = roll(); return r < 0.55 ? roll() * 400 : r < 0.85 ? roll() * 9_000 : 9_000 + roll() * 60_000; };
      const word = req?.body.granted ? this.saying : null;
      const [lostThere, lostBack] = [roll() < 0.07, roll() < 0.07];
      if (lostThere) return void clock.in(slow(), alive(() => no(new Error("lost"))));
      clock.in(slow(), () => {
        let r: unknown = { consents: day.rows };
        if (req) {
          day.rows = [{ ...req.body, at: new Date(clock.now).toISOString() } as Row];
          if (req.body.granted) { day.held = word; if (word) word.landed = clock.now; }
          else { day.held = null; const last = day.last(); if (last && !last.yes) last.landed ||= clock.now; }
          day.log.push(`${clock.now % 1e9} account: ${req.body.granted ? "yes" : "no"}`);
          r = { consent: day.rows[0] };
        }
        clock.in(slow(), alive(() => lostBack ? no(new Error("lost")) : ok(r)));
      });
    }) } as never;
    if (this.browser.kept.get("tn.tilly-off")) void this.code.saveNoAgain(this.api, ME, () => true); // as every page does (session/unsavedNo.ts)
  }
  api!: never;
  private saying: Said | null = null;
  storage(e: { key: string; oldValue: string | null; newValue: string | null }) {
    if (this.code.saidNoElsewhere(e as never, ME)) this.noes++;
    this.hear.forEach((f) => f(e));
  }
  /** A tap on the card, as the Ask page does it (app/(consumer)/ask/AskAnswer.tsx). */
  async say(yes: boolean) {
    const { day } = this.browser;
    const { life, noes } = this;
    const word: Said = { yes, at: day.clock.now, device: this.browser.n, landed: 0 };
    day.said.push(word);
    day.log.push(`${day.clock.now % 1e9} ${this.browser.n}.${this.n} says ${yes ? "yes" : "no"}`);
    // The body is read as it is sent, so the answer of the row is known there.
    const api = { call: (name: string, req: { body: { granted: boolean } }) => { this.saying = req?.body.granted ? word : null; return (this.api as { call: (n: string, r: unknown) => unknown }).call(name, req); } } as never;
    try {
      await this.code.recordTilly(api, ME, { type: "ai_assistant", granted: yes, wordingVersion: "c-ai-1", surface: "web.ask" }, () => true);
    } catch { return; }
    if (life === this.life && yes && this.noes === noes && !this.code.noWaits(ME)) day.sent(this.browser.n, word);
  }
  async ask() {
    const { life, noes } = this;
    if (this.code.noWaits(ME)) void this.code.saveNoAgain(this.api, ME, () => true);
    const said = await this.code.accountAnswer(this.api, ME).catch(() => null);
    if (life === this.life && this.noes === noes && said === "yes") {
      this.browser.day.log.push(`${this.browser.day.clock.now % 1e9} ${this.browser.n}.${this.n} QUESTION`);
      this.browser.day.sent(this.browser.n);
    }
  }
}

async function play(seed: number) {
  const roll = dice(seed);
  const day = new Day(roll, seed % 5 !== 0); // one browser in five has no locks between tabs
  if (roll() < 0.5) day.rows = [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask", at: new Date(day.clock.now - 3_600_000).toISOString() }];
  const browsers = [new Browser(day, 0, 2), new Browser(day, 1, 1)];
  const tabs = browsers.flatMap((b) => b.tabs);
  const any = () => tabs[Math.floor(roll() * tabs.length)]!;
  const pause = () => { const r = roll(); return r < 0.6 ? roll() * 300 : r < 0.9 ? roll() * 6_000 : roll() * 40_000; };
  for (let i = 3 + Math.floor(roll() * 9); i > 0; i--) {
    const r = roll();
    const tab = any();
    if (r < 0.3) void tab.say(true);
    else if (r < 0.6) void tab.say(false);
    else if (r < 0.75) tab.load();
    else void tab.ask();
    await day.clock.run(pause());
  }
  // The day goes on: everything has landed, and the browsers have looked once more.
  for (let i = 0; i < 3; i++) {
    await day.clock.run(100_000 + roll() * 200_000);
    for (const t of tabs) void t.ask();
  }
  await day.clock.run(900_000);
  const last = day.last();
  const { late } = day;
  // From here on a no of the same browser stands in the account as well, for every device there is.
  for (const t of tabs) void t.ask();
  await day.clock.run(200_000);
  if (day.late > late) day.wrong.push("a late yes of the same browser still stands in the account");
  if (last && !last.yes && last.landed && day.rows[0]!.granted && day.held?.device === last.device) day.wrong.push("the account holds a yes that is older than the no");
  return day;
}

it("the last word stands: 3,000 random days, no question after a no", async () => {
  let [out, noes, crossed, stopped, late] = [0, 0, 0, 0, 0];
  const wrong: string[] = [];
  for (let seed = 1; seed <= 3_000; seed++) {
    const day = await play(seed);
    out += day.out;
    crossed += day.crossed;
    late += day.late;
    stopped += day.stopped;
    if (day.last()?.yes === false) noes++;
    if (day.wrong.length) wrong.push(`day ${seed}: ${day.wrong.join("; ")}\n  ${day.log.join("\n  ")}`);
  }
  console.log(`3000 days, ${noes} end with a no; ${out} questions sent, ${wrong.length} days wrong; ${crossed} crossed on two devices, ${stopped} stopped by the API's own no, ${late} from another device before a late yes was put right.`);
  expect(wrong.length, wrong.slice(0, 2).join("\n")).toBe(0);
  // The days are not empty ones.
  expect(noes).toBeGreaterThan(1_000);
  expect(out).toBeGreaterThan(1_000);
}, 120_000);

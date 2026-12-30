// The person's last word about Tilly is the only judge (src/consumer/me/tillyAnswer.ts). Random days of one made-up person:
// three tabs in two browsers (two of them share one), answers and questions in any order, page loads in the middle, and
// saves that are slow, lost on the way there or on the way back, or land after the page has given up on them. The code is
// the real one, once for each tab. The clock is made up too, so a day takes a moment. The API is played by its own rule: a yes
// that did not know of the no is refused.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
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
/** `knew`: the account's answers that its browser had heard of. */
type Said = { yes: boolean; at: number; device: number; landed: number; knew: Set<string>; tab: Tab };
/** How long a tab takes at most to hear another. */
const TOLD_MS = 3;

/** The set-ups. `off`: each browser's clock is wrong by an hour or a day. `full`: the browser keeps no new note, `refused`:
 * it keeps and gives nothing at all. */
type SetUp = "ordinary" | "two devices" | "full" | "refused" | "clocks off";

class Day {
  clock = new Clock();
  rows: Row[] = [];
  /** Everything the person said, in the order they said it. */
  said: Said[] = [];
  /** The account's yes of this moment is of this answer. */
  held: Said | null = null;
  out = 0;
  wrong: string[] = [];
  /** The account already held a no as the question came: the API reads nothing then (apps/api/src/modules/ask/said-no.ts). */
  stopped = 0;
  /** The API said that a no was saved since. */
  refusals = 0;
  unsure = 0;
  /** No delays and no losses from now on. */
  calm = false;
  /** The last word of the day, before the check of what is asked again. */
  dayEnd: boolean | null = null;
  log: string[] = [];
  constructor(readonly roll: () => number, readonly locks: boolean, readonly setUp: SetUp) {}
  last() { return this.said.at(-1); }
  /** Can this tab not know of the no? Its page is gone, its browser kept nothing, and the API does not have it. Or, where the
   * browser keeps nothing, the word of the other tab is still on its way: `TOLD_MS`, the shortest time there is. */
  unseen(no: Said, tab: Tab) {
    if (this.setUp !== "full" && this.setUp !== "refused") return false;
    return (this.setUp === "refused" && !no.landed && tab.loaded >= no.at) || (tab !== no.tab && this.clock.now - no.at <= TOLD_MS);
  }
  sent(tab: Tab) {
    this.out++;
    const from = tab.browser.n;
    const last = this.last();
    if (!last || last.yes || this.unseen(last, tab)) return;
    // Before it is saved no other device can know it.
    if (from !== last.device && !last.landed) return;
    if (!this.held && (from !== last.device || (this.setUp === "refused" && tab.loaded >= last.at))) return void this.stopped++;
    this.wrong.push(`question from ${from} after a no on ${last.device}`);
  }
  /** As the API does it (apps/api/src/modules/consents/routes.ts), one answer after the other. */
  save(body: Omit<Row, "at"> & { lastKnownAt?: string | null }, word: Said | null): Row {
    const before = this.rows[0];
    if (body.granted && body.lastKnownAt !== undefined && before && !before.granted && (body.lastKnownAt === null || Date.parse(body.lastKnownAt) !== Date.parse(before.at))) {
      this.refusals++;
      this.log.push(`${this.clock.now % 1e9} account: yes refused`);
      throw Object.assign(new Error("since"), { status: 409, code: "answered_since" });
    }
    this.rows = [{ type: body.type, granted: body.granted, wordingVersion: body.wordingVersion, surface: body.surface, at: new Date(this.clock.now).toISOString() }];
    if (body.granted) { this.held = word; if (word) word.landed = this.clock.now; }
    else { this.held = null; const last = this.last(); if (last && !last.yes) last.landed ||= this.clock.now; }
    this.log.push(`${this.clock.now % 1e9} account: ${body.granted ? "yes" : "no"}`);
    return this.rows[0]!;
  }
}

class Browser {
  kept = new Map<string, string>();
  tabs: Tab[] = [];
  /** What this browser's clock is wrong by. */
  off = 0;
  /** No room for a new note. */
  full = false;
  /** The times of the account's answers that a page here was told of. */
  heard = new Set<string>();
  private lock: Array<{ tab: Tab; go: () => void }> = [];
  constructor(readonly day: Day, readonly n: number, tabs: number) { for (let i = 0; i < tabs; i++) this.tabs.push(new Tab(this, i)); }
  storage(tab: () => Tab) {
    const set = (key: string, v: string | null) => {
      const oldValue = this.kept.get(key) ?? null;
      if (v === null) this.kept.delete(key); else this.kept.set(key, v);
      for (const other of this.tabs) if (other !== tab() && v !== oldValue) this.day.clock.in(this.day.roll() * TOLD_MS, () => other.storage({ key, oldValue, newValue: v }));
    };
    const no = () => { throw new Error("SecurityError"); };
    if (this.day.setUp === "refused") return { getItem: no, setItem: no, removeItem: no };
    return { getItem: (k: string) => this.kept.get(k) ?? null, setItem: (k: string, v: string) => { if (this.full) throw new Error("QuotaExceededError"); set(k, String(v)); }, removeItem: (k: string) => set(k, null) };
  }
  /** `BroadcastChannel`: to every other tab that is open. */
  tell(from: Tab, data: unknown) { for (const other of this.tabs) if (other !== from) other.told(data); }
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
  /** All its places in the line go first, so none of them comes up after the page has gone. */
  gone(tab: Tab) {
    const first = this.lock[0];
    this.lock = this.lock.filter((l) => l.tab !== tab);
    if (this.lock[0] !== first) this.lock[0]?.go();
  }
}

/** A tab as it is between two page loads: what comes after it is gone is heard by nobody. */
class Tab {
  code!: Code;
  private life = 0;
  loaded = 0;
  /** What stays in this tab over a page load. */
  private session = new Map<string, string>();
  private channel: { onmessage?: (e: { data: unknown }) => void } = {};
  private hear = new Set<(e: unknown) => void>();
  private noes = 0;
  constructor(readonly browser: Browser, readonly n: number) { this.load(); }
  load() {
    this.browser.gone?.(this);
    const life = ++this.life;
    this.loaded = this.browser.day.clock.now;
    this.hear = new Set();
    const { day } = this.browser;
    const alive = <A extends unknown[]>(f: (...a: A) => void) => (...a: A) => { if (life === this.life) f(...a); };
    const window = { addEventListener: (_: string, f: (e: unknown) => void) => this.hear.add(f), removeEventListener: (_: string, f: (e: unknown) => void) => this.hear.delete(f) };
    const navigator = day.locks ? { locks: { request: (_: string, work: () => Promise<unknown>) => this.browser.request(this, work) } } : {};
    class Now extends Date { static now() { return day.clock.now + browser.off; } }
    const { browser, session } = this;
    const channel: Tab["channel"] = this.channel = {};
    const Channel = function () { return Object.assign(channel, { postMessage: (data: unknown) => browser.tell(self, data) }); };
    const self = this; // eslint-disable-line @typescript-eslint/no-this-alias
    const no = () => { throw new Error("SecurityError"); };
    const mine = day.setUp === "refused" ? { getItem: no, setItem: no, removeItem: no } : { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v), removeItem: (k: string) => session.delete(k) };
    const exports = {};
    new Function("exports", "require", "sessionStorage", "BroadcastChannel", "localStorage", "navigator", "window", "setTimeout", "clearTimeout", "Date", CODE)(
      exports, (name: string) => name.endsWith("consentFlow") ? consentFlow : real(name), mine, Channel, this.browser.storage(() => this), navigator, window,
      (f: () => void, ms = 0) => day.clock.in(ms, alive(f)), (t: unknown) => day.clock.drop(t), Now,
    );
    this.code = exports as Code;
    this.code.onNoted((e) => { if (this.code.saidNoElsewhere(e, ME)) this.noes++; }); // as the Ask page does
    this.api = { call: (name: string, req?: { body: Omit<Row, "at"> }) => new Promise((ok, no) => {
      const { roll, clock } = day;
      const slow = () => { if (day.calm) return roll() * 200; const r = roll(); return r < 0.55 ? roll() * 400 : r < 0.85 ? roll() * 9_000 : 9_000 + roll() * 60_000; };
      const word = req?.body.granted ? this.saying : null;
      const [lostThere, lostBack] = [roll() < 0.07 && !day.calm, roll() < 0.07 && !day.calm];
      if (lostThere) return void clock.in(slow(), alive(() => no(new Error("lost"))));
      clock.in(slow(), () => {
        let r: unknown = { consents: day.rows };
        let e: unknown;
        try { if (req) r = { consent: day.save(req.body, word) }; } catch (why) { e = why; }
        const at = day.rows[0]?.at;
        clock.in(slow(), alive(() => {
          if (lostBack) return no(new Error("lost"));
          if (e) return no(e as Error);
          if (at) this.browser.heard.add(at);
          ok(r);
        }));
      });
    }) } as never;
    if (day.setUp !== "refused" && (this.browser.kept.get("tn.tilly-off") || session.get("tn.tilly-off"))) void this.code.saveNoAgain(this.api, ME, () => true); // as every page does (session/unsavedNo.ts)
  }
  api!: never;
  private saying: Said | null = null;
  storage(e: { key: string; oldValue: string | null; newValue: string | null }) {
    this.hear.forEach((f) => f(e));
  }
  told(data: unknown) {
    const { life } = this;
    this.browser.day.clock.in(this.browser.day.roll() * TOLD_MS, () => { if (life === this.life) this.channel.onmessage?.({ data }); });
  }
  /** A tap on the card, as the Ask page does it (app/(consumer)/ask/AskAnswer.tsx). */
  async say(yes: boolean) {
    const { day } = this.browser;
    const { life, noes } = this;
    const word: Said = { yes, at: day.clock.now, device: this.browser.n, landed: 0, knew: new Set(this.browser.heard), tab: this };
    day.said.push(word);
    day.log.push(`${day.clock.now % 1e9} ${this.browser.n}.${this.n} says ${yes ? "yes" : "no"}`);
    // The body is read as it is sent, so the answer of the row is known there.
    const api = { call: (name: string, req: { body: { granted: boolean } }) => { this.saying = req?.body.granted ? word : null; return (this.api as { call: (n: string, r: unknown) => unknown }).call(name, req); } } as never;
    try {
      await this.code.recordTilly(api, ME, { type: "ai_assistant", granted: yes, wordingVersion: "c-ai-1", surface: "web.ask" }, () => true);
    } catch { return; }
    if (life === this.life && yes && this.noes === noes && !this.code.noWaits(ME)) day.sent(this);
  }
  /** `yes` when the question went out. */
  async ask(): Promise<boolean> {
    const { life, noes } = this;
    if (this.code.noWaits(ME)) void this.code.saveNoAgain(this.api, ME, () => true);
    const said = await this.code.accountAnswer(this.api, ME).catch(() => null);
    if (life === this.life && this.noes === noes && said === "yes") {
      this.browser.day.log.push(`${this.browser.day.clock.now % 1e9} ${this.browser.n}.${this.n} QUESTION`);
      this.browser.day.sent(this);
      return true;
    }
    return false;
  }
}

async function play(seed: number, setUp: SetUp) {
  const roll = dice(seed);
  const day = new Day(roll, seed % 5 !== 0, setUp); // one browser in five has no locks between tabs
  if (roll() < 0.5) day.rows = [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask", at: new Date(day.clock.now - 3_600_000).toISOString() }];
  const browsers = [new Browser(day, 0, 2), new Browser(day, 1, 1)];
  const tabs = browsers.flatMap((b) => b.tabs);
  if (setUp === "clocks off") for (const b of browsers) b.off = [-86_400_000, -3_600_000, 3_600_000, 86_400_000][Math.floor(roll() * 4)]!;
  if (setUp === "full") for (const b of browsers) b.full = roll() < 0.6; // the others fill up in the middle of the day
  let turn = 0;
  const any = () => tabs[Math.floor(roll() * tabs.length)]!;
  const pause = () => { const r = roll(); return r < 0.6 ? roll() * 300 : r < 0.9 ? roll() * 6_000 : roll() * 40_000; };
  for (let i = 3 + Math.floor(roll() * 9); i > 0; i--) {
    const r = roll();
    // Two devices: the next tap is mostly on the other one, while the last is still being saved.
    const tab = setUp === "two devices" && roll() < 0.7 ? browsers[turn++ % 2]!.tabs[0]! : any();
    if (setUp === "full" && roll() < 0.2) for (const b of browsers) b.full = true;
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
  await day.clock.run(seed % 2 ? 900_000 : 60_000);
  const last = day.last();
  // From here on a no of the same browser stands in the account as well, for every device there is.
  for (const t of tabs) void t.ask();
  await day.clock.run(200_000);
  if (last && !last.yes && last.landed && day.rows[0]!.granted) day.wrong.push("the account holds a yes that is older than the no");
  // A no that was lost is sent again. Counted on its own: the account has a yes from another device that this browser had
  // not heard of as the no was said. Nobody can say which came first, so it is not written over (`yesSince`).
  if (last && !last.yes && !last.landed && day.rows[0]?.granted && !browsers[last.device]!.tabs.every((t) => day.unseen(last, t))) {
    if (last.knew.has(day.rows[0].at) || day.held?.device === last.device) day.wrong.push("a lost no was not sent again");
    else day.unsure++;
  }
  day.dayEnd = last?.yes ?? null;
  // Nobody is asked again and again: with a connection that works each browser (each tab, where the browser
  // keeps nothing for all of them) asks once more at most, and then no more.
  day.calm = true;
  await day.clock.run(100_000);
  const asks = async (t: Tab) => { const went = t.ask(); await day.clock.run(3_000); return went; };
  for (const t of setUp === "refused" || setUp === "full" ? tabs : browsers.map((b) => b.tabs[0]!)) {
    if (await asks(t)) continue;
    void t.say(true);
    await day.clock.run(3_000);
    if (!(await asks(t))) day.wrong.push(`asked again after a yes on ${t.browser.n}.${t.n}`);
  }
  for (const t of tabs) if (!(await asks(t))) day.wrong.push(`asked again later on ${t.browser.n}.${t.n}`);
  return day;
}

const DAYS = 3_000;
describe.each<SetUp>(["ordinary", "two devices", "full", "refused", "clocks off"])("%s", (setUp) => {
  it("the last word stands: 3,000 random days, no question after a no, and no yes asked for again and again", async () => {
    let [out, noes, stopped, refusals, unsure] = [0, 0, 0, 0, 0];
    const wrong: string[] = [];
    for (let seed = 1; seed <= DAYS; seed++) {
      const day = await play(seed, setUp);
      out += day.out;
      stopped += day.stopped;
      refusals += day.refusals;
      unsure += day.unsure;
      if (day.dayEnd === false) noes++;
      if (day.wrong.length) wrong.push(`day ${seed}: ${day.wrong.join("; ")}\n  ${day.log.join("\n  ")}`);
    }
    console.log(`${setUp}: ${DAYS} days, ${noes} end with a no; ${out} questions sent, ${wrong.length} days wrong; ${stopped} stopped by the API's own no, ${refusals} times a yes refused, ${unsure} lost noes beside a yes nobody can put in order.`);
    expect(wrong.length, wrong.slice(0, 2).join("\n")).toBe(0);
    // The days are not empty ones.
    expect(noes).toBeGreaterThan(1_000);
    expect(out).toBeGreaterThan(1_000);
  }, 240_000);
});

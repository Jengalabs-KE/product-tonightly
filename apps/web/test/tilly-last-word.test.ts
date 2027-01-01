// The person's last word about Tilly is the only judge (src/consumer/me/tillyAnswer.ts). Random days of one made-up person:
// three tabs in two browsers (two of them share one), answers and questions in any order, page loads in the middle, and
// saves that are slow, lost on the way there or on the way back, or land after the page has given up on them. The code is
// the real one, once for each tab. The clock is made up too, so a day takes a moment. The API is played by its own rule: a yes
// that did not know of the no is refused. In some set-ups tabs are opened and closed too, and an old phone app answers.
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
/** `sure`: a page was told that this no is saved. */
type Said = { yes: boolean; at: number; device: number; landed: number; tab: Tab | null; sure?: boolean };
/** How long a tab takes at most to hear another. */
const TOLD_MS = 3;

/** The set-ups. `off`: each browser's clock is wrong by an hour or a day. `full`: the browser keeps no new note, `refused`:
 * it keeps and gives nothing at all. */
type SetUp = "ordinary" | "two devices" | "full" | "refused" | "clocks off" | "new tabs" | "full, new tabs" | "refused, new tabs" | "full, a tab opened after a no" | "a yes on the phone" | "full, a yes on the phone";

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
  /** A no that was sent again lay over a later yes: how often, for each no. Twice only when a reply was slow or lost. */
  over = new Map<Said, number>();
  /** No delays and no losses from now on. */
  calm = false;
  /** The last word of the day, before the check of what is asked again. */
  dayEnd: boolean | null = null;
  log: string[] = [];
  constructor(readonly roll: () => number, readonly locks: boolean, readonly setUp: SetUp) {}
  last() { return this.said.at(-1); }
  get full() { return this.setUp.startsWith("full"); }
  get refused() { return this.setUp.startsWith("refused"); }
  /** Can this tab not know of the no? No tab that knew it was open when this one was, its browser kept nothing, and the API
   * does not have it. Or, where the browser keeps nothing, the word of the other tab is still on its way: `TOLD_MS`. */
  unseen(no: Said, tab: Tab) {
    if (!this.full && !this.refused) return false;
    return (!no.landed && !tab.knows.has(no)) || (tab !== no.tab && this.clock.now - no.at <= TOLD_MS);
  }
  sent(tab: Tab) {
    this.out++;
    const from = tab.browser.n;
    const last = this.last();
    if (!last || last.yes || this.unseen(last, tab)) return;
    // Before it is saved no other device can know it.
    if (from !== last.device && !last.landed) return;
    if (!this.held && (from !== last.device || !tab.knows.has(last))) return void this.stopped++;
    this.wrong.push(`question from ${from} after a no on ${last.device}`);
  }
  /** As the API does it (apps/api/src/modules/consents/routes.ts), one answer after the other. */
  save(body: Omit<Row, "at"> & { lastKnownAt?: string | null }, word: Said | null, from: number, sure?: boolean): Row {
    const before = this.rows[0];
    if (body.granted && body.lastKnownAt !== undefined && before && !before.granted && (body.lastKnownAt === null || Date.parse(body.lastKnownAt) !== Date.parse(before.at))) {
      this.refusals++;
      this.log.push(`${this.clock.now % 1e9} account: yes refused`);
      throw Object.assign(new Error("since"), { status: 409, code: "answered_since" });
    }
    this.rows = [{ type: body.type, granted: body.granted, wordingVersion: body.wordingVersion, surface: body.surface, at: new Date(this.clock.now).toISOString() }];
    if (body.granted) { this.held = word; if (word) word.landed = this.clock.now; }
    else {
      // Sent again: which no it is, and whether it lies over a yes that was said after it.
      const no = !word && this.said.filter((w) => !w.yes && w.device === from).at(-1);
      if (no && this.held && this.said.indexOf(this.held) > this.said.indexOf(no)) {
        if (sure && this.over.has(no)) this.wrong.push("a no that was saved lay over one later yes after the other");
        this.over.set(no, (this.over.get(no) ?? 0) + 1);
      }
      this.held = null; const last = this.last(); if (last && !last.yes) last.landed ||= this.clock.now;
    }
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
  private opened = 0;
  private lock: Array<{ tab: Tab; go: () => void }> = [];
  constructor(readonly day: Day, readonly n: number, tabs: number) { for (let i = 0; i < tabs; i++) this.open(); }
  /** A new tab: it has nothing of its own yet. */
  open() {
    const tab = new Tab(this, this.opened++);
    this.tabs.push(tab);
    this.day.log.push(`${this.day.clock.now % 1e9} ${this.n}.${tab.n} opened`);
    return tab;
  }
  storage(tab: () => Tab) {
    const set = (key: string, v: string | null) => {
      const oldValue = this.kept.get(key) ?? null;
      if (v === null) this.kept.delete(key); else this.kept.set(key, v);
      for (const other of this.tabs) if (other !== tab() && v !== oldValue) this.day.clock.in(this.day.roll() * TOLD_MS, () => other.storage({ key, oldValue, newValue: v }));
    };
    const no = () => { throw new Error("SecurityError"); };
    if (this.day.refused) return { getItem: no, setItem: no, removeItem: no };
    return { getItem: (k: string) => this.kept.get(k) ?? null, setItem: (k: string, v: string) => { if (this.full) throw new Error("QuotaExceededError"); set(k, String(v)); }, removeItem: (k: string) => set(k, null) };
  }
  /** `BroadcastChannel`: to every other tab that is open. */
  tell(from: Tab, data: unknown) { for (const other of this.tabs) if (other !== from) other.told(from, data); }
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
  /** The noes that this tab can know of: said while it was open, known to another tab as it opened, or kept over its page load. */
  knows = new Set<Said>();
  /** What stays in this tab over a page load. */
  private session = new Map<string, string>();
  private channel: { onmessage?: (e: { data: unknown }) => void } = {};
  private hear = new Set<(e: unknown) => void>();
  private noes = 0;
  constructor(readonly browser: Browser, readonly n: number) { this.load(); }
  load() {
    this.browser.gone?.(this);
    const life = ++this.life;
    this.knows = new Set([this, ...this.browser.tabs].filter((t) => t !== this || !this.browser.day.refused).flatMap((t) => [...t.knows]));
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
    const mine = day.refused ? { getItem: no, setItem: no, removeItem: no } : { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v), removeItem: (k: string) => session.delete(k) };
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
      const word = this.saying;
      this.saying = null;
      const saidNo = req && !req.body.granted ? word ?? day.said.filter((w) => !w.yes && w.device === this.browser.n).at(-1) : undefined;
      const sure = saidNo?.sure;
      const [lostThere, lostBack] = [roll() < 0.07 && !day.calm, roll() < 0.07 && !day.calm];
      if (lostThere) return void clock.in(slow(), alive(() => no(new Error("lost"))));
      clock.in(slow(), () => {
        let r: unknown = { consents: day.rows };
        let e: unknown;
        try { if (req) r = { consent: day.save(req.body, word, this.browser.n, sure) }; } catch (why) { e = why; }
        clock.in(slow(), alive(() => {
          if (lostBack) return no(new Error("lost"));
          if (e) return no(e as Error);
          if (saidNo) saidNo.sure = true;
          ok(r);
        }));
      });
    }) } as never;
    if (!day.refused && (this.browser.kept.get("tn.tilly-off") || session.get("tn.tilly-off"))) void this.code.saveNoAgain(this.api, ME, () => true); // as every page does (session/unsavedNo.ts)
  }
  api!: never;
  private saying: Said | null = null;
  storage(e: { key: string; oldValue: string | null; newValue: string | null }) {
    this.hear.forEach((f) => f(e));
  }
  /** When the last word of each tab comes in: what one tab says is heard in the order it was said, as in a browser. */
  private due = new Map<Tab, number>();
  told(from: Tab, data: unknown) {
    const { life } = this;
    const { clock, roll } = this.browser.day;
    const at = Math.max(this.due.get(from) ?? 0, clock.now + Math.ceil(roll() * TOLD_MS));
    this.due.set(from, at);
    clock.in(at - clock.now, () => { if (life === this.life) this.channel.onmessage?.({ data }); });
  }
  /** Closed: nobody hears or says anything here any more. What was sent goes on. */
  close() {
    this.life++;
    this.browser.gone(this);
    this.browser.tabs = this.browser.tabs.filter((t) => t !== this);
    this.browser.day.log.push(`${this.browser.day.clock.now % 1e9} ${this.browser.n}.${this.n} closed`);
  }
  /** A tap on the card, as the Ask page does it (app/(consumer)/ask/AskAnswer.tsx). */
  async say(yes: boolean) {
    const { day } = this.browser;
    const { life, noes } = this;
    const word: Said = { yes, at: day.clock.now, device: this.browser.n, landed: 0, tab: this };
    day.said.push(word);
    if (!yes) for (const t of this.browser.tabs) t.knows.add(word);
    day.log.push(`${day.clock.now % 1e9} ${this.browser.n}.${this.n} says ${yes ? "yes" : "no"}`);
    // The body is read as it is sent, so the answer of the row is known there.
    const api = { call: (name: string, req: { body: { granted: boolean } }) => { this.saying = req ? word : null; return (this.api as { call: (n: string, r: unknown) => unknown }).call(name, req); } } as never;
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
  const newTabs = setUp.endsWith("new tabs") || setUp.endsWith("after a no");
  const open = () => browsers.flatMap((b) => b.tabs);
  /** The phone: an old app, whose answer is saved as it is tapped, and says nothing of what it knew. */
  const phone = (yes: boolean) => {
    const word: Said = { yes, at: day.clock.now, device: 2, landed: 0, tab: null };
    day.said.push(word);
    day.log.push(`${day.clock.now % 1e9} phone says ${yes ? "yes" : "no"}`);
    day.save({ type: "ai_assistant", granted: yes, wordingVersion: "c-ai-1", surface: "ios.ask" }, word, 2);
  };
  if (setUp === "clocks off") for (const b of browsers) b.off = [-86_400_000, -3_600_000, 3_600_000, 86_400_000][Math.floor(roll() * 4)]!;
  if (day.full) for (const b of browsers) b.full = roll() < 0.6; // the others fill up in the middle of the day
  let turn = 0;
  const any = () => { const tabs = open(); return tabs[Math.floor(roll() * tabs.length)]!; };
  const pause = () => { const r = roll(); return r < 0.6 ? roll() * 300 : r < 0.9 ? roll() * 6_000 : roll() * 40_000; };
  if (setUp.endsWith("after a no")) {
    // What can go wrong there: the account holds a yes, a no is being saved or is lost, and a tab is opened just after.
    for (const b of browsers) b.full = true;
    if (!day.rows.length) phone(true);
    for (const t of open()) void t.ask();
    await day.clock.run(pause());
    const b = browsers[0]!;
    void b.tabs[Math.floor(roll() * 2)]!.say(false);
    await day.clock.run(TOLD_MS + roll() * 500);
    void b.open().ask();
    await day.clock.run(pause());
  }
  for (let i = 3 + Math.floor(roll() * 9); i > 0; i--) {
    const r = roll();
    // Two devices: the next tap is mostly on the other one, while the last is still being saved.
    const tab = setUp === "two devices" && roll() < 0.7 ? browsers[turn++ % 2]!.tabs[0]! : any();
    if (day.full && roll() < 0.2) for (const b of browsers) b.full = true;
    if (newTabs && roll() < 0.3) {
      // Opened with a question, as from another page's Ask field; or closed.
      if (roll() < 0.7 || tab.browser.tabs.length === 1) void tab.browser.open().ask(); else tab.close();
    } else if (setUp.endsWith("phone") && roll() < 0.3) phone(roll() < 0.8);
    else if (r < 0.3) void tab.say(true);
    else if (r < 0.6) void tab.say(false);
    else if (r < 0.75) tab.load();
    else void tab.ask();
    await day.clock.run(pause());
  }
  // The day goes on: everything has landed, and the browsers have looked once more.
  for (let i = 0; i < 3; i++) {
    await day.clock.run(100_000 + roll() * 200_000);
    for (const t of open()) void t.ask();
  }
  await day.clock.run(seed % 2 ? 900_000 : 60_000);
  const last = day.last();
  // From here on a no of the same browser stands in the account as well, for every device there is.
  for (const t of open()) void t.ask();
  await day.clock.run(200_000);
  if (last && !last.yes && last.landed && day.rows[0]!.granted) day.wrong.push("the account holds a yes that is older than the no");
  // A no that was lost is sent again, whatever the account holds by then.
  if (last && !last.yes && !last.landed && day.rows[0]?.granted && !browsers[last.device]!.tabs.every((t) => day.unseen(last, t))) day.wrong.push("a lost no was not sent again");
  day.dayEnd = last?.yes ?? null;
  // Nobody is asked again and again: with a connection that works each browser (each tab, where the browser
  // keeps nothing for all of them) asks once more at most, and then no more.
  day.calm = true;
  await day.clock.run(100_000);
  const asks = async (t: Tab) => { const went = t.ask(); await day.clock.run(3_000); return went; };
  for (const t of day.refused || day.full ? open() : browsers.map((b) => b.tabs[0]!)) {
    if (await asks(t)) continue;
    void t.say(true);
    await day.clock.run(3_000);
    if (!(await asks(t))) day.wrong.push(`asked again after a yes on ${t.browser.n}.${t.n}`);
  }
  for (const t of open()) if (!(await asks(t))) day.wrong.push(`asked again later on ${t.browser.n}.${t.n}`);
  return day;
}

const DAYS = 3_000;
describe.each<SetUp>(["ordinary", "two devices", "full", "refused", "clocks off", "new tabs", "full, new tabs", "refused, new tabs", "full, a tab opened after a no", "a yes on the phone", "full, a yes on the phone"])("%s", (setUp) => {
  it("the last word stands: 3,000 random days, no question after a no, and no yes asked for again and again", async () => {
    let [out, noes, stopped, refusals, over, twice] = [0, 0, 0, 0, 0, 0];
    const wrong: string[] = [];
    for (let seed = 1; seed <= DAYS; seed++) {
      const day = await play(seed, setUp);
      out += day.out;
      stopped += day.stopped;
      refusals += day.refusals;
      over += day.over.size;
      twice += [...day.over.values()].filter((n) => n > 1).length;
      if (day.dayEnd === false) noes++;
      if (day.wrong.length) wrong.push(`day ${seed}: ${day.wrong.join("; ")}\n  ${day.log.join("\n  ")}`);
    }
    console.log(`${setUp}: ${DAYS} days, ${noes} end with a no; ${out} questions sent, ${wrong.length} days wrong; ${stopped} stopped by the API's own no, ${refusals} times a yes refused, ${over} noes lay over a later yes, ${twice} of them more than once (a slow or lost reply).`);
    expect(wrong.length, wrong.slice(0, 2).join("\n")).toBe(0);
    // The days are not empty ones.
    expect(noes).toBeGreaterThan(1_000);
    expect(out).toBeGreaterThan(1_000);
  }, 240_000);
});

// @vitest-environment jsdom
// Two tabs of one browser give, take back, save and read the answer about Tilly at the same time, with every request and
// reply delayed at random (src/consumer/me/tillyAnswer.ts). The person's last word stands. All data is made up.
import { beforeEach, describe, expect, it, vi } from "vitest";

const ME = "u-made-up";
type Tab = typeof import("../src/consumer/me/tillyAnswer");
/** A tab has its own copy of the code; both have the same storage and the same locks. */
async function tab(): Promise<Tab> {
  vi.resetModules();
  return import("../src/consumer/me/tillyAnswer");
}
/** The browser's locks: one holder at a time, in the order they asked. */
function locks() {
  let line: Promise<unknown> = Promise.resolve();
  return { request: (_name: string, work: () => Promise<unknown>) => { const mine = line.then(work); line = mine.catch(() => undefined); return mine; } };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rows: Array<{ type: string; granted: boolean; wordingVersion: string; at: string }>;
let fails = 0; // how often a save is lost, of 1
let clock = 0;
const add = (granted: boolean) => { rows = [...rows, { type: "ai_assistant", granted, wordingVersion: "c-ai-1", at: new Date(Math.max(clock + 1, Date.now())).toISOString() }]; clock = Date.parse(rows.at(-1)!.at); };
const some = () => wait(Math.random() * 3);
const api = {
  call: async (name: string, req?: { body: { granted: boolean } }) => {
    await some();
    if (name === "recordConsent" && Math.random() < fails) throw new Error("lost");
    if (name === "recordConsent") add(req!.body.granted);
    const now = { consents: rows };
    await some();
    return now;
  },
} as never;
const body = (granted: boolean) => ({ type: "ai_assistant" as const, granted, wordingVersion: "c-ai-1", surface: "web.ask" });
const still = () => true;

beforeEach(() => {
  localStorage.clear();
  rows = [];
  clock = 0;
  fails = 0;
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { locks: locks() }));
  return () => vi.unstubAllGlobals();
});

describe("answers and reads at the same moment", () => {
  it("a no, saved or lost, is never read as a yes, in either tab: 200 times", async () => {
    const [a, b] = [await tab(), await tab()];
    fails = 0.4;
    for (let i = 0; i < 200; i++) {
      localStorage.clear();
      rows = [];
      add(true);
      const no = a.recordTilly(api, ME, body(false), still).catch(() => undefined);
      const reads = [a.accountAnswer(api, ME), b.accountAnswer(api, ME), no.then(() => b.accountAnswer(api, ME))];
      const again = [b.saveNoAgain(api, ME, still), wait(Math.random() * 4).then(() => a.saveNoAgain(api, ME, still))];
      expect(await Promise.all(reads)).toEqual(["no", "no", "no"]);
      await Promise.all([no, ...again]);
      expect(await b.accountAnswer(api, ME)).toBe("no");
    }
  }, 60_000);

  it("a yes in one tab and then a no in the other: the no is the last one saved, and not lifted by the yes", async () => {
    const [a, b] = [await tab(), await tab()];
    for (let i = 0; i < 60; i++) {
      rows = [];
      localStorage.clear();
      const yes = a.recordTilly(api, ME, body(true), still);
      if (i % 2) await wait(Math.random() * 3);
      const no = b.recordTilly(api, ME, body(false), still);
      await yes;
      expect(await a.accountAnswer(api, ME)).toBe("no");
      await no;
      expect(rows.map((r) => r.granted)).toEqual([true, false]);
    }
  }, 60_000);

  it("a no that waits and then a yes in the other tab: the yes is the last one saved, and lifts it", async () => {
    const [a, b] = [await tab(), await tab()];
    for (let i = 0; i < 60; i++) {
      rows = [];
      add(true);
      localStorage.setItem("tn.tilly-off", a.noteFor(ME));
      const again = a.saveNoAgain(api, ME, still);
      if (i % 2) await wait(Math.random() * 6);
      await b.recordTilly(api, ME, body(true), still);
      await again;
      expect(rows.at(-1)!.granted).toBe(true);
      expect(a.noWaits(ME)).toBe(false);
      expect(await a.accountAnswer(api, ME)).toBe("yes");
    }
  }, 60_000);

  it("while a yes over an older no is being saved, the no holds; a yes that is lost leaves it", async () => {
    const a = await tab();
    localStorage.setItem("tn.tilly-off", a.noteFor(ME));
    fails = 1;
    const yes = a.recordTilly(api, ME, body(true), still);
    expect(a.noWaits(ME)).toBe(true);
    await expect(yes).rejects.toThrow("lost");
    expect(a.noWaits(ME)).toBe(true);
  });
});

describe("a save that is given up", () => {
  const hurry = () => {
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => real(f, ms === 15_000 ? 30 : ms, ...a)) as never);
    return () => vi.restoreAllMocks();
  };

  it("a no does not go past a yes that may still be saved: it is sent once that is settled, and holds here until then", async () => {
    const a = await tab();
    const done = hurry();
    const order: boolean[] = [];
    let late!: () => void;
    const slow = { call: (name: string, req?: { body: { granted: boolean } }) => {
      if (name === "listConsents") return Promise.resolve({ consents: rows });
      if (!req!.body.granted) { order.push(false); add(false); return Promise.resolve({}); }
      return new Promise((r) => { late = () => { order.push(true); add(true); r({}); }; });
    } } as never;
    await expect(a.recordTilly(slow, ME, body(true), still)).rejects.toThrow("No answer in time.");
    await expect(a.recordTilly(slow, ME, body(false), still)).rejects.toThrow("No answer in time.");
    expect(order).toEqual([]);
    expect(await a.accountAnswer(slow, ME)).toBe("no");
    late();
    await wait(5);
    expect(order).toEqual([true, false]);
    expect(await a.accountAnswer(slow, ME)).toBe("no");
    done();
  });

  it("one that had not started never starts, and one for somebody who has left is not sent as the next person's", async () => {
    const a = await tab();
    const done = hurry();
    const sent: boolean[] = [];
    const fine = { call: (_name: string, req: { body: { granted: boolean } }) => { sent.push(req.body.granted); return Promise.resolve({}); } } as never;
    // Another tab, asleep, has the lock for longer than the limit.
    let wake!: () => void;
    void navigator.locks.request("tn-tilly", () => new Promise<void>((r) => { wake = r; }));
    await expect(a.recordTilly(fine, ME, body(true), still)).rejects.toThrow("No answer in time.");
    wake();
    await wait(5);
    expect(sent).toEqual([]);
    await expect(a.recordTilly(fine, ME, body(true), () => false)).rejects.toThrow("Somebody else");
    expect(sent).toEqual([]);
    done();
  });
});

describe("the note of a no", () => {
  it("does not say whose it is, differs each time, and is found by its own account only", async () => {
    const a = await tab();
    const [one, two] = [a.noteFor(ME), a.noteFor(ME)];
    expect(one).not.toContain(ME);
    expect(one.split("@")[0]).not.toBe(two.split("@")[0]);
    localStorage.setItem("tn.tilly-off", [a.noteFor("u-someone-else"), one].join(","));
    expect(a.noWaits(ME)).toBe(true);
    expect(a.noWaits("u-made-uq")).toBe(false);
    // A thousand accounts, one note: nobody else is taken for them.
    expect(Array.from({ length: 1000 }, (_, i) => `u-${i}`).filter((id) => a.noWaits(id))).toEqual([]);
  });
});

// @vitest-environment jsdom
// Two tabs of one browser give, take back, save and read the answer about Tilly at the same time, with every request and
// reply delayed at random (src/consumer/me/tillyAnswer.ts). The person's last word stands. All data is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    expect(localStorage.getItem("tn.tilly-yes")).toBeNull(); // so it is not looked for either
    await expect(a.recordTilly(fine, ME, body(true), () => false)).rejects.toThrow("Somebody else");
    expect(sent).toEqual([]);
    done();
  });
});

/** The API as it is, with each save landing, and its reply coming, when the test says so. */
function slowApi() {
  const saves: Array<{ yes: boolean; land: () => void; reply: () => void; lose: () => void }> = [];
  const call = (name: string, req?: { body: { granted: boolean; surface: string } }) => {
    if (name === "listConsents") return Promise.resolve({ consents: rows });
    let row: unknown;
    return new Promise((ok, no) => saves.push({
      yes: req!.body.granted,
      land: () => { add(req!.body.granted); rows = [Object.assign(rows.at(-1)!, { surface: req!.body.surface })]; row = rows[0]; },
      reply: () => ok({ consent: row }),
      lose: () => no(new Error("lost")),
    }));
  };
  const all = async (i: number) => { saves[i]!.land(); saves[i]!.reply(); await wait(2); };
  return { api: { call } as never, saves, all };
}
/** The limit, and the time until a page looks once more, pass in a moment. */
const quick = () => {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: []) => {
    const t = real(f, ms === 15_000 ? 20 : ms === 30_000 ? 40 : ms, ...a);
    if (ms === 30_000) looks.push(t);
    return t;
  }) as never);
};
/** A tab of one test must not look once more in the next one. */
const looks: Array<ReturnType<typeof setTimeout>> = [];

describe("the last word", () => {
  afterEach(() => { vi.restoreAllMocks(); looks.splice(0).forEach((t) => clearTimeout(t)); });

  it("answers in two tabs are saved in the order of the taps", async () => {
    const [a, b] = [await tab(), await tab()];
    const { api: slow, saves, all } = slowApi();
    const taps = [a.recordTilly(slow, ME, body(false), still), a.recordTilly(slow, ME, body(true), still), b.recordTilly(slow, ME, body(false), still)];
    for (let i = 0; i < 3; i++) { await wait(2); await all(i); }
    await Promise.all(taps);
    expect(saves.map((s) => s.yes)).toEqual([false, true, false]);
    expect(await a.accountAnswer(slow, ME)).toBe("no");
  });

  it("a page load while a yes is out, and then a no: the no holds on, and when the yes has landed it is saved again", async () => {
    const before = await tab();
    const { api: slow, saves, all } = slowApi();
    void before.recordTilly(slow, ME, body(true), still).catch(() => undefined);
    await wait(2);
    // The page has gone, and its lock with it. Its yes is still on the way, and nobody hears the reply.
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { locks: locks() }));
    const after = await tab();
    quick();
    const no = after.recordTilly(slow, ME, body(false), still);
    await wait(2);
    await all(1);
    await no;
    expect(after.noWaits(ME)).toBe(true);
    expect(after.noUnsaved(ME)).toBe(false); // the Privacy page does not call it unsaved
    saves[0]!.land();
    expect(await after.accountAnswer(slow, ME)).toBe("no");
    // The page only stays open.
    await vi.waitFor(() => expect(saves).toHaveLength(3));
    await all(2);
    expect(saves[2]!.yes).toBe(false);
    expect(rows.at(-1)!.granted).toBe(false);
    expect(await after.accountAnswer(slow, ME)).toBe("no");
  });

  it("a yes that is given up on, a no in another tab, and then the yes lands: the no is saved again at once", async () => {
    const [a, b] = [await tab(), await tab()];
    const { api: slow, saves, all } = slowApi();
    quick();
    await expect(a.recordTilly(slow, ME, body(true), still)).rejects.toThrow("No answer in time.");
    const no = b.recordTilly(slow, ME, body(false), still);
    await wait(2);
    await all(1);
    await no;
    await all(0);
    expect(saves.map((s) => s.yes)).toEqual([true, false, false]);
    await all(2);
    expect(rows.at(-1)!.granted).toBe(false);
    // Nothing is out any more, so nothing stays here.
    expect([a.noWaits(ME), localStorage.getItem("tn.tilly-yes")]).toEqual([false, null]);
  });

  it("an older no that is tried again does not take away the note of a newer one that is lost", async () => {
    const a = await tab();
    localStorage.setItem("tn.tilly-off", a.noteFor(ME));
    rows = [];
    add(false); // the older one is in the account: only its reply was lost
    const { api: slow, saves, all } = slowApi();
    const again = a.saveNoAgain(slow, ME, still);
    const yes = a.recordTilly(slow, ME, body(true), still);
    const no = a.recordTilly(slow, ME, body(false), still);
    no.catch(() => undefined);
    await again;
    await wait(2);
    await all(0);
    await yes;
    saves[1]!.lose();
    await expect(no).rejects.toThrow("lost");
    expect(rows.at(-1)!.granted).toBe(true);
    expect(a.noUnsaved(ME)).toBe(true);
    expect(await a.accountAnswer(slow, ME)).toBe("no");
  });

  it("a no said while the answer is read, and one saved in that time too: a reply that still says yes is not used", async () => {
    for (const saved of [false, true]) {
      localStorage.clear();
      rows = [];
      add(true);
      const a = await tab();
      const old = rows;
      let come!: () => void;
      const read = a.accountAnswer({ call: () => new Promise((r) => { come = () => r({ consents: old }); }) } as never, ME);
      const { api: slow, saves, all } = slowApi();
      const no = a.recordTilly(slow, ME, body(false), still);
      no.catch(() => undefined);
      await wait(2);
      if (saved) await all(0); else saves[0]!.lose();
      await wait(2);
      expect(a.noWaits(ME)).toBe(!saved);
      come();
      expect(await read).not.toBe("yes");
    }
  });

  it("a no here, and soon after it a yes that this browser did not hear of: it is not used here and not written over; a yes said here is", async () => {
    const a = await tab();
    const { api: slow, saves, all } = slowApi();
    const no = a.recordTilly(slow, ME, body(false), still);
    await wait(2);
    await all(0);
    await no;
    add(true);
    rows = [Object.assign(rows.at(-1)!, { surface: "web.ask" })];
    expect(await a.accountAnswer(slow, ME)).toBe(null);
    await a.saveNoAgain(slow, ME, still);
    expect(saves).toHaveLength(1);
    const yes = a.recordTilly(slow, ME, body(true), still);
    await wait(2);
    await all(1);
    await yes;
    expect(await a.accountAnswer(slow, ME)).toBe("yes");
  });

  it("a yes from the phone long after a no here counts at once", async () => {
    const a = await tab();
    const { api: slow, all } = slowApi();
    const no = a.recordTilly(slow, ME, body(false), still);
    await wait(2);
    await all(0);
    await no;
    clock = Date.now() + 3_600_000;
    add(true);
    expect(await a.accountAnswer(slow, ME)).toBe("yes");
  });

  it("a yes that got no reply counts only once the person says it again; what was out for too long is forgotten", async () => {
    const a = await tab();
    const { api: slow, saves, all } = slowApi();
    const yes = a.recordTilly(slow, ME, body(true), still);
    yes.catch(() => undefined);
    await wait(2);
    saves[0]!.land();
    saves[0]!.lose();
    await expect(yes).rejects.toThrow("lost");
    expect(a.yesUnsure(ME)).toBe(true);
    expect(await a.accountAnswer(slow, ME)).toBe(null);
    const again = a.recordTilly(slow, ME, body(true), still);
    await wait(2);
    await all(1);
    await again;
    expect(await a.accountAnswer(slow, ME)).toBe("yes");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 700_000);
    expect(a.yesUnsure(ME)).toBe(false);
    expect(await a.accountAnswer(slow, ME)).toBe("yes");
    expect(localStorage.getItem("tn.tilly-yes")).toBeNull();
  });

  it("a no holds on over a yes that is out, and then the phone says yes: that one is newer, and is not written over", async () => {
    const a = await tab();
    const { api: slow, saves, all } = slowApi();
    const yes = a.recordTilly(slow, ME, body(true), still);
    yes.catch(() => undefined);
    await vi.waitFor(() => expect(saves).toHaveLength(1));
    saves[0]!.lose();
    const no = a.recordTilly(slow, ME, body(false), still);
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    await all(1);
    await no;
    expect(a.noWaits(ME)).toBe(true);
    clock = Date.now() + 60_000;
    add(true);
    rows = [Object.assign(rows.at(-1)!, { surface: "ios.ask" })];
    await a.saveNoAgain(slow, ME, still);
    expect(saves).toHaveLength(2);
    expect(a.noWaits(ME)).toBe(false);
  });

  it("a no that waited too long behind a yes is not sent past a newer yes that is being saved in another tab", async () => {
    const [a, b] = [await tab(), await tab()];
    const { api: slow, saves, all } = slowApi();
    quick();
    await expect(a.recordTilly(slow, ME, body(true), still)).rejects.toThrow("No answer in time.");
    await expect(a.recordTilly(slow, ME, body(false), still)).rejects.toThrow("No answer in time.");
    vi.restoreAllMocks();
    looks.splice(0).forEach((t) => clearTimeout(t));
    const newer = b.recordTilly(slow, ME, body(true), still);
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    await all(0);
    await wait(5);
    expect(saves).toHaveLength(2);
    await all(1);
    await newer;
    await wait(5);
    expect(saves.map((s) => s.yes)).toEqual([true, true]);
    expect(await b.accountAnswer(slow, ME)).toBe("yes");
  });

  it("two of a kind, and their replies come in the other order than they were saved: the one that landed late is asked about", async () => {
    const [a, b] = [await tab(), await tab()];
    const { api: slow, saves } = slowApi();
    quick();
    await expect(a.recordTilly(slow, ME, body(true), still)).rejects.toThrow("No answer in time.");
    vi.restoreAllMocks();
    const second = b.recordTilly(slow, ME, body(true), still);
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    saves[1]!.land();
    saves[0]!.land();
    saves[0]!.reply();
    await wait(2);
    saves[1]!.reply();
    await second;
    expect(await b.accountAnswer(slow, ME)).toBe(null);
  });

  it("a yes the API refuses is not out: a no after it leaves nothing here", async () => {
    const a = await tab();
    const refuse = { call: () => Promise.reject(Object.assign(new Error("no"), { status: 429 })) } as never;
    await expect(a.recordTilly(refuse, ME, body(true), still)).rejects.toThrow("no");
    expect(localStorage.getItem("tn.tilly-yes")).toBeNull();
  });

  it("a page that stays open tries a lost no again by itself", async () => {
    const a = await tab();
    const { api: slow, saves, all } = slowApi();
    quick();
    const no = a.recordTilly(slow, ME, body(false), still);
    no.catch(() => undefined);
    await wait(2);
    saves[0]!.lose();
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    await all(1);
    expect(a.noWaits(ME)).toBe(false);
  });

  it("a saved no that is only marked as such is no new no for the other tabs", async () => {
    const a = await tab();
    const one = a.noteFor(ME);
    const told = (oldValue: string | null, newValue: string) => a.saidNoElsewhere({ key: "tn.tilly-off", oldValue, newValue } as StorageEvent, ME);
    expect([told(null, one), told(one, `${one}@${Date.now()}`), told(one, a.noteFor(ME))]).toEqual([true, false, true]);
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

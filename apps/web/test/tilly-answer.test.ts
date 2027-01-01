// @vitest-environment jsdom
// Two tabs of one browser give, take back, save and read the answer about Tilly at the same time, with every request and
// reply delayed at random (src/consumer/me/tillyAnswer.ts). The person's last word stands. All data is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ME = "u-made-up";
type Tab = typeof import("../src/consumer/me/tillyAnswer");
/** A tab that has just been opened. It has its own copy of the code; all have the same storage and the same locks. */
async function newTab(): Promise<Tab> {
  vi.resetModules();
  return import("../src/consumer/me/tillyAnswer");
}
/** One that has been open for a moment: its short look at the other tabs is over. */
async function tab(): Promise<Tab> {
  const t = await newTab();
  await t.looked;
  return t;
}
/** All tabs are closed: nobody hears or replies any more. */
const channels: BroadcastChannel[] = [];
const closeTabs = () => channels.splice(0).forEach((c) => c.close());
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
  const Real = BroadcastChannel;
  vi.stubGlobal("BroadcastChannel", class extends Real { constructor(name: string) { super(name); channels.push(this); } });
  return () => { closeTabs(); vi.unstubAllGlobals(); };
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

  it("and once more after that one fails too, for as long as it stays open", async () => {
    const a = await tab();
    const { api: slow, saves, all } = slowApi();
    quick();
    const no = a.recordTilly(slow, ME, body(false), still);
    no.catch(() => undefined);
    await wait(2);
    saves[0]!.lose();
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    saves[1]!.lose();
    await vi.waitFor(() => expect(saves).toHaveLength(3));
    await all(2);
    expect(a.noWaits(ME)).toBe(false);
  });

  it("a saved no that is only marked as such is no new no for the other tabs", async () => {
    const a = await tab();
    const one = a.noteFor(ME);
    const told = (oldValue: string | null, newValue: string) => a.saidNoElsewhere({ key: "tn.tilly-off", oldValue, newValue } as StorageEvent, ME);
    expect([told(null, one), told(one, `${one}@${Date.now()}`), told(one, a.noteFor(ME))]).toEqual([true, false, true]);
  });
});

/** The API as it is now: a yes that did not know of the account's no is refused. `phone`: an answer from another device. */
function strictApi() {
  const bodies: Array<{ granted: boolean; lastKnownAt?: string | null }> = [];
  let lose = false;
  const phone = (granted: boolean, at = Date.now()) => { rows = [{ type: "ai_assistant", granted, wordingVersion: "c-ai-1", surface: "ios.ask", at: new Date(at).toISOString() } as never]; };
  const call = async (name: string, req?: { body: { granted: boolean; surface: string; lastKnownAt?: string | null } }) => {
    if (name === "listConsents") return { consents: rows };
    const { lastKnownAt, ...b } = req!.body;
    bodies.push(req!.body);
    if (lose) throw new Error("lost");
    const before = rows[0];
    if (b.granted && before && !before.granted && lastKnownAt !== undefined && lastKnownAt !== before.at) throw Object.assign(new Error("since"), { status: 409, code: "answered_since" });
    phone(b.granted, Math.max(Date.now(), Date.parse(before?.at ?? "") + 1 || 0));
    Object.assign(rows[0]!, b);
    return { consent: rows[0] };
  };
  return { api: { call } as never, bodies, phone, losing: (is: boolean) => { lose = is; } };
}

describe("two devices at one moment", () => {
  it("a yes says which answer it rests on, as it was at the tap; refused, nothing is out, and the next yes rests on the no", async () => {
    const a = await tab();
    const { api: strict, bodies, phone } = strictApi();
    phone(true, 1_700_000_000_000);
    await a.accountAnswer(strict, ME);
    // The line is held for a moment: the yes is tapped, then the no is said on the phone, and this browser reads it.
    let go!: () => void;
    void navigator.locks.request("tn-tilly", () => new Promise<void>((r) => { go = r; }));
    const yes = a.recordTilly(strict, ME, body(true), still);
    phone(false, 1_700_000_100_000);
    expect(await a.accountAnswer(strict, ME)).toBe("no");
    go();
    await expect(yes).rejects.toMatchObject({ code: "answered_since" });
    expect(rows[0]!.granted).toBe(false);
    expect([a.yesUnsure(ME), await a.accountAnswer(strict, ME)]).toEqual([false, "no"]);
    await a.recordTilly(strict, ME, body(true), still);
    expect(bodies.map((b) => b.lastKnownAt)).toEqual(["2023-11-14T22:13:20.000Z", "2023-11-14T22:15:00.000Z"]);
    expect(await a.accountAnswer(strict, ME)).toBe("yes");
  });

  it("refused without having read the account before: it is read then, so the person is asked once more and not again", async () => {
    const a = await tab();
    const { api: strict, bodies, phone } = strictApi();
    phone(false);
    await expect(a.recordTilly(strict, ME, body(true), still)).rejects.toMatchObject({ code: "answered_since" });
    await a.recordTilly(strict, ME, body(true), still);
    expect(bodies.map((b) => b.lastKnownAt === null)).toEqual([true, false]);
  });

  it("a read that was asked for earlier and comes in later does not make this browser forget the newer answer", async () => {
    const a = await tab();
    const { api: strict, bodies, phone } = strictApi();
    phone(true, 1_700_000_000_000);
    const old = rows;
    let come!: () => void;
    const late = a.readAnswers({ call: () => new Promise((r) => { come = () => r({ consents: old }); }) } as never, ME);
    phone(false, 1_700_000_100_000);
    await a.accountAnswer(strict, ME);
    come();
    await late;
    await a.recordTilly(strict, ME, body(true), still);
    expect(bodies[0]!.lastKnownAt).toBe("2023-11-14T22:15:00.000Z");
  });

  it("an answer saved from here is known at once, also when a read that was asked for before it comes in after it", async () => {
    const a = await tab();
    const { api: strict, bodies, phone } = strictApi();
    phone(true, 1_700_000_000_000);
    const old = rows;
    let come!: () => void;
    const late = a.readAnswers({ call: () => new Promise((r) => { come = () => r({ consents: old }); }) } as never, ME);
    await a.recordTilly(strict, ME, body(false), still);
    const no = rows[0]!.at;
    come();
    await late;
    // No read since: the person changes their mind on the same page.
    await a.recordTilly(strict, ME, body(true), still);
    expect(bodies.at(-1)!.lastKnownAt).toBe(no);
    expect(rows[0]!.granted).toBe(true);
  });

  it("a no said while the account could not be read, and lost: it is sent again over the yes that is found there", async () => {
    const a = await tab();
    const { api: strict, phone, losing } = strictApi();
    await expect(a.accountAnswer({ call: () => Promise.reject(new Error("down")) } as never, ME)).rejects.toThrow("down");
    losing(true);
    await expect(a.recordTilly(strict, ME, body(false), still)).rejects.toThrow("lost");
    losing(false);
    phone(true, 1_700_000_000_000);
    await a.saveNoAgain(strict, ME, still);
    expect(rows[0]!.granted).toBe(false);
  });

  it("a yes from another browser while one from here may still land: written over once at most, and then it stands", async () => {
    const a = await tab();
    const { api: strict, bodies, losing } = strictApi();
    losing(true);
    await expect(a.recordTilly(strict, ME, body(true), still)).rejects.toThrow("lost");
    losing(false);
    await a.recordTilly(strict, ME, body(false), still);
    expect(a.noWaits(ME)).toBe(true); // it holds on, as the yes may still land
    const elsewhere = () => { rows = [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "web.ask", at: new Date(Date.parse(rows[0]!.at) + 1_000).toISOString() } as never]; };
    elsewhere();
    await a.saveNoAgain(strict, ME, still);
    expect(rows[0]!.granted).toBe(false);
    elsewhere();
    await a.saveNoAgain(strict, ME, still);
    expect(rows[0]!.granted).toBe(true);
    expect(bodies.map((b) => b.granted)).toEqual([true, false, false]);
  });

  it("says only the API's reason after a refusal: it is known that the yes was not saved", async () => {
    const a = await tab();
    const why = () => "the reason";
    expect(a.notSaved(Object.assign(new Error(), { code: "answered_since" }), why)).toBe("the reason");
    expect(a.notSaved(new Error(), why)).toBe("We couldn't confirm that your answer was saved. the reason");
  });
});

describe("a no that was not saved is always sent again", () => {
  /** A yes here whose reply is lost, then a no that is lost. */
  async function lost() {
    const a = await tab();
    const s = strictApi();
    s.phone(false, 1_700_000_000_000);
    await a.accountAnswer(s.api, ME);
    s.losing(true);
    await expect(a.recordTilly(s.api, ME, body(true), still)).rejects.toThrow("lost");
    await expect(a.recordTilly(s.api, ME, body(false), still)).rejects.toThrow("lost");
    s.losing(false);
    return { a, ...s };
  }

  it("the account still has an older no: that is not this one, so this one is sent, and once", async () => {
    const { a, api: strict, bodies } = await lost();
    await a.saveNoAgain(strict, ME, still);
    await a.saveNoAgain(strict, ME, still);
    expect(bodies.map((b) => b.granted)).toEqual([true, false, false]);
    // A yes that rested on the older no is refused now.
    await expect((strict as { call: (n: string, r: unknown) => Promise<unknown> }).call("recordConsent", { body: { ...body(true), lastKnownAt: new Date(1_700_000_000_000).toISOString() } })).rejects.toMatchObject({ code: "answered_since" });
  });

  it("over a yes from another device while one from here may still land: once, and the next yes stands", async () => {
    const { a, api: strict, bodies, phone } = await lost();
    phone(true);
    rows = [Object.assign(rows[0]!, { surface: "web.ask" })];
    await a.saveNoAgain(strict, ME, still);
    expect(rows[0]!.granted).toBe(false);
    phone(true, Date.parse(rows[0]!.at) + 1_000);
    rows = [Object.assign(rows[0]!, { surface: "web.ask" })];
    await a.saveNoAgain(strict, ME, still);
    expect(rows[0]!.granted).toBe(true);
    expect(bodies).toHaveLength(3);
  });
});

describe("a browser that keeps no new note", () => {
  const real = Storage.prototype.setItem;
  /** `both`: the storage of the tab has no room either. `off`: they give nothing at all. */
  function full(off = false, both = off) {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (both || this === localStorage) throw new Error("QuotaExceededError");
      real.call(this, k, v);
    });
    if (off) for (const name of ["getItem", "removeItem"] as const) vi.spyOn(Storage.prototype, name).mockImplementation(() => { throw new Error("SecurityError"); });
  }
  beforeEach(() => sessionStorage.clear());
  // What one tab told the others is heard before the next test: here all tabs have one storage for their tab.
  afterEach(async () => { vi.restoreAllMocks(); looks.splice(0).forEach((t) => clearTimeout(t)); await wait(10); sessionStorage.clear(); });

  it.each([["full", false], ["off", true]])("storage %s: a no in one tab is told to the others at once, before it is saved, and so is its end", async (_name, off) => {
    const [a, b] = [await tab(), await tab()];
    full(off, true); // the two tabs of this test have one storage for their tab, unlike in a browser
    add(true);
    const { api: slow, saves, all } = slowApi();
    const told: boolean[] = [];
    const stop = b.onNoted((e) => told.push(b.saidNoElsewhere(e, ME)));
    const changed = vi.fn();
    const end = b.watchNo(ME, changed);
    const no = a.recordTilly(slow, ME, body(false), still);
    await vi.waitFor(() => expect(b.noWaits(ME)).toBe(true));
    expect(told).toContain(true);
    expect(changed).toHaveBeenCalled();
    expect(await b.accountAnswer(slow, ME)).toBe("no"); // the account still says yes
    await all(0);
    await no;
    await vi.waitFor(() => expect(b.noWaits(ME)).toBe(false));
    expect(saves).toHaveLength(1);
    stop();
    end();
  });

  it.each([["full", false], ["off", true]])("storage %s: a tab opened while a no is being saved asks the open ones, and answers nothing before it has heard", async (_name, off) => {
    const a = await tab();
    full(off, true);
    add(true);
    const { api: slow, saves } = slowApi();
    void a.recordTilly(slow, ME, body(false), still).catch(() => undefined);
    const b = await newTab();
    expect(b.noWaits(ME)).toBe(false);
    expect(await b.accountAnswer(slow, ME)).toBe("no"); // the account still says yes
    expect(b.noUnsaved(ME)).toBe(true);
    // One that is opened with no other tab there does not wait for long.
    closeTabs();
    const c = await newTab();
    const from = performance.now();
    expect(await c.accountAnswer(slow, ME)).toBe("yes");
    expect(performance.now() - from).toBeLessThan(1_000);
    expect(saves).toHaveLength(1);
  });

  it("a tab that said something itself while it was opening keeps that, whatever the others reply; of a visitor only a no is passed on", async () => {
    const a = await tab();
    full(false, true);
    a.keepVisitorAnswer(true);
    const { api: slow } = slowApi();
    void a.recordTilly(slow, ME, body(false), still).catch(() => undefined);
    const b = await newTab();
    void b.recordTilly(slow, ME, body(false), still).catch(() => undefined);
    const changed = vi.fn();
    const end = b.watchNo(ME, changed);
    await b.looked;
    expect(changed).not.toHaveBeenCalled();
    expect(b.visitorAnswer()).toBeNull();
    end();
  });

  it("a yes that is saved with no older no here tells the others nothing about a no: one they have just noted would go with it", async () => {
    const a = await tab();
    full(false, true);
    const heard: string[] = [];
    const other = new BroadcastChannel("tilly");
    other.onmessage = ({ data }) => void heard.push(data[0]);
    const { api: strict } = strictApi();
    await a.recordTilly(strict, ME, body(true), still);
    await wait(20);
    expect(heard).toContain("tn.tilly-yes");
    expect(heard).not.toContain("tn.tilly-off");
  });

  it("a no goes at once, also while a yes is still out: a page load may forget it", async () => {
    const a = await tab();
    full();
    const { api: slow, saves } = slowApi();
    void a.recordTilly(slow, ME, body(true), still).catch(() => undefined);
    await wait(2);
    const no = a.recordTilly(slow, ME, body(false), still);
    expect(saves.map((s) => s.yes)).toEqual([true, false]);
    saves[1]!.land();
    saves[1]!.reply();
    await no;
  });

  it("with no reply to it in time the page is told so, and shows how it ends", async () => {
    const a = await tab();
    full();
    const { api: slow, saves } = slowApi();
    quick();
    const e = await a.recordTilly(slow, ME, body(false), still).catch((e: unknown) => e as { later: Promise<void> });
    expect(a.noUnsaved(ME)).toBe(true);
    saves[0]!.land();
    saves[0]!.reply();
    await (e as { later: Promise<void> }).later;
    expect(a.noWaits(ME)).toBe(false);
  });

  it("full: a reload of the tab still knows the no, and the note goes when it is saved", async () => {
    const before = await tab();
    full();
    add(true);
    const { api: slow, saves, all } = slowApi();
    void before.recordTilly(slow, ME, body(false), still).catch(() => undefined);
    const after = await tab();
    expect(await after.accountAnswer(slow, ME)).toBe("no");
    await all(0);
    expect(saves).toHaveLength(1);
    expect(sessionStorage.getItem("tn.tilly-off")).toBeNull();
    await vi.waitFor(() => expect(after.noWaits(ME)).toBe(false));
  });

  it("full: a reload still knows of a yes that is out, so a lost no is sent again when that yes has landed", async () => {
    const before = await tab();
    full();
    const { api: slow, saves } = slowApi();
    void before.recordTilly(slow, ME, body(true), still).catch(() => undefined);
    const after = await tab();
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator) as Navigator, { locks: locks() })); // its lock went with the page
    await after.accountAnswer(slow, ME); // no answer yet
    const no = after.recordTilly(slow, ME, body(false), still);
    await vi.waitFor(() => expect(saves).toHaveLength(2));
    saves[1]!.lose();
    await expect(no).rejects.toThrow("lost");
    saves[0]!.land();
    void after.saveNoAgain(slow, ME, still);
    await vi.waitFor(() => expect(saves.map((s) => s.yes)).toEqual([true, false, false]));
    saves[2]!.land();
    saves[2]!.reply();
    await vi.waitFor(() => expect(rows.at(-1)!.granted).toBe(false));
  });

  it("every page looks for such a note as it opens", async () => {
    const { sendUnsavedNo } = await import("../src/consumer/session/unsavedNo");
    const a = await tab();
    sessionStorage.setItem("tn.tilly-off", a.noteFor(ME));
    add(true);
    const { api: strict, bodies } = strictApi();
    await sendUnsavedNo(strict, ME, still);
    expect(bodies.map((b) => b.granted)).toEqual([false]);
  });

  it("full: a visitor's no is told too, and their older yes is not there after a reload", async () => {
    const [a, b] = [await tab(), await tab()];
    a.keepVisitorAnswer(true);
    expect(b.visitorAnswer()).toBe("yes");
    full();
    a.keepVisitorAnswer(false);
    await vi.waitFor(() => expect(b.visitorAnswer()).toBe("no"));
    // A new tab is told by the open ones. With none open their no is gone, and the older yes too.
    expect((await tab()).visitorAnswer()).toBe("no");
    closeTabs();
    expect((await tab()).visitorAnswer()).toBeNull();
  });
});

describe("a browser whose clock is wrong", () => {
  afterEach(() => { vi.restoreAllMocks(); looks.splice(0).forEach((t) => clearTimeout(t)); });
  const HOUR = 3_600_000;
  it.each([-24 * HOUR, -HOUR, HOUR, 24 * HOUR])("by %i ms: a lost no is sent again, over the yes it knew and over a newer one from the phone, once", async (off) => {
    const now = Date.now();
    for (const newer of [false, true]) {
      localStorage.clear();
      vi.restoreAllMocks();
      const a = await tab();
      vi.spyOn(Date, "now").mockImplementation(() => now + off);
      const { api: strict, bodies, phone, losing } = strictApi();
      phone(true, now - 60_000);
      expect(await a.accountAnswer(strict, ME)).toBe("yes");
      losing(true);
      await expect(a.recordTilly(strict, ME, body(false), still)).rejects.toThrow("lost");
      losing(false);
      if (newer) phone(true, now + 60_000);
      expect(a.yesSince(ME, rows[0] as never)).toBe(newer);
      await a.saveNoAgain(strict, ME, still);
      expect(bodies.map((b) => b.granted)).toEqual([false, false]);
      expect(rows[0]!.granted).toBe(false);
      expect(a.noUnsaved(ME)).toBe(false);
      expect(await a.accountAnswer(strict, ME)).toBe("no");
      // The next yes from the phone stands.
      phone(true, now + 120_000);
      await a.saveNoAgain(strict, ME, still);
      expect(rows[0]!.granted).toBe(true);
      expect(bodies).toHaveLength(2);
    }
  });

  it("by a day: a yes from here that landed late, with its reply lost, is not used until the person says it again", async () => {
    const now = Date.now();
    for (const off of [-24 * HOUR, 24 * HOUR]) {
      localStorage.clear();
      vi.restoreAllMocks();
      const a = await tab();
      vi.spyOn(Date, "now").mockImplementation(() => now + off);
      const { api: strict, losing } = strictApi();
      losing(true);
      await expect(a.recordTilly(strict, ME, body(true), still)).rejects.toThrow("lost");
      losing(false);
      rows = [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "web.ask", at: new Date(now).toISOString() } as never];
      expect(await a.accountAnswer(strict, ME)).toBeNull();
    }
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

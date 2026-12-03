import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../../../lib/db";
import { consentHandlers } from "../routes";
import { gateWhere, personalisationCopy, syncPersonalisationCopy, viewerSwitches, type ViewerSwitches } from "../switch";

/**
 * Unit tests for the consent switch (pex31). No database: a small fake transaction records the text
 * and the values of every statement. Ids are made up.
 */

const ME = "00000000-0000-0000-0000-000000000001";
const OTHER = "00000000-0000-0000-0000-000000000002";

interface Call {
  text: string;
  values: unknown[];
}

/** A tagged-template function like postgres.js's `tx`. It answers the insert and the consent read. */
function fakeTx(opts: { consentRows?: { granted: boolean }[] } = {}) {
  const calls: Call[] = [];
  const tx = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ text, values });
    if (/^insert into public\.consents/.test(text)) {
      const [, type, granted, wordingVersion, surface] = values as [string, string, boolean, string, string];
      return [{ type, granted, wordingVersion, surface, at: new Date(0) }];
    }
    if (/^select type, granted, wording_version, surface, at from public\.consents/.test(text)) {
      return (opts.consentRows ?? []).map((r) => ({ type: "location", wordingVersion: "v1", surface: "test", at: new Date(0), ...r }));
    }
    return [];
  }) as unknown as import("../../../lib/db").Tx;
  return { tx, calls };
}

function fakeDb(tx: import("../../../lib/db").Tx) {
  const seen: { role: string; userId?: string | null }[] = [];
  const db = {
    service: async (actor: string | null, fn: (t: typeof tx) => Promise<unknown>) => {
      seen.push({ role: "service", userId: actor });
      return fn(tx);
    },
    asCaller: async (userId: string | null, fn: (t: typeof tx) => Promise<unknown>) => {
      seen.push({ role: userId ? "authenticated" : "anon", userId });
      return fn(tx);
    },
  } as unknown as Db;
  return { db, seen };
}

async function record(type: string, granted: boolean, userId = ME) {
  const { tx, calls } = fakeTx();
  const { db } = fakeDb(tx);
  const out = await consentHandlers.recordConsent!({
    deps: { db },
    user: { userId },
    body: { type, granted, wordingVersion: "v1", surface: "test" },
  } as never);
  return { calls, out };
}

const onTasteProfiles = (calls: Call[]) => calls.filter((c) => c.text.includes("taste_profiles"));

describe("personalisation copy", () => {
  it("no answer is off", () => {
    expect(personalisationCopy(null)).toBe(false);
    expect(personalisationCopy(undefined)).toBe(false);
  });

  it("latest answer decides", async () => {
    const table: { answers: boolean[]; copy: boolean }[] = [
      { answers: [], copy: false },
      { answers: [true], copy: true },
      { answers: [false], copy: false },
      { answers: [true, false], copy: false },
      { answers: [true, false, true], copy: true },
      { answers: [false, true], copy: true },
      { answers: [true, true, false, false], copy: false },
    ];
    for (const { answers, copy } of table) {
      const latest = answers.length ? { granted: answers[answers.length - 1]! } : null;
      expect(personalisationCopy(latest), JSON.stringify(answers)).toBe(copy);
      // The same list through the handler: the last copy written is the answer of the last request.
      let written: unknown = undefined;
      for (const granted of answers) {
        const { calls } = await record("personalisation", granted);
        written = onTasteProfiles(calls).at(-1)?.values[0];
      }
      if (answers.length) expect(written, JSON.stringify(answers)).toBe(copy);
    }
  });

  it("withdrawal writes the copy", async () => {
    const { calls, out } = await record("personalisation", false);
    const texts = calls.map((c) => c.text);
    const insertAt = texts.findIndex((t) => t.startsWith("insert into public.consents"));
    const updateAt = texts.findIndex((t) => t.startsWith("update public.taste_profiles"));
    expect(insertAt).toBe(0);
    expect(updateAt).toBe(1); // right after the insert, on the same tx (one fake tx saw both)
    expect(calls[updateAt]!.values[0]).toBe(false);
    expect(out).toMatchObject({ consent: { type: "personalisation", granted: false } });
  });

  it("saying yes writes true", async () => {
    const { calls } = await record("personalisation", true);
    expect(onTasteProfiles(calls)).toHaveLength(1);
    expect(onTasteProfiles(calls)[0]!.values[0]).toBe(true);
  });

  it("other types leave the copy", async () => {
    for (const type of ["location", "contacts", "marketing", "microphone", "notifications", "sensitive_profile", "whatsapp_reminders"]) {
      for (const granted of [true, false]) {
        const { calls } = await record(type, granted);
        expect(onTasteProfiles(calls), `${type} ${granted}`).toHaveLength(0);
      }
    }
  });

  it("own row only", async () => {
    const { calls } = await record("personalisation", false, OTHER);
    const [update] = onTasteProfiles(calls);
    expect(update!.values).toEqual([false, OTHER]);
    expect(update!.text).toMatch(/where user_id = \?$/);
  });

  it("sync creates no profile and runs on the given tx", async () => {
    const { tx, calls } = fakeTx();
    await syncPersonalisationCopy(tx, ME, true);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.text).toMatch(/^update public\.taste_profiles set personalisation = \?/);
    expect(calls[0]!.text).not.toMatch(/insert/i);
    expect(calls[0]!.values).toEqual([true, ME]);
  });

  it("existing clears stay", async () => {
    const sens = await record("sensitive_profile", false);
    expect(sens.calls.some((c) => c.text.startsWith("delete from public.user_sensitive") && c.values[0] === ME)).toBe(true);
    const loc = await record("location", false);
    expect(loc.calls.some((c) => c.text.startsWith("update public.plan_private_needs set start_point = null") && c.values[0] === ME)).toBe(true);
    // Granting clears nothing.
    expect((await record("sensitive_profile", true)).calls.some((c) => c.text.startsWith("delete from"))).toBe(false);
    expect((await record("location", true)).calls.some((c) => c.text.includes("plan_private_needs"))).toBe(false);
    // Withdrawing personalisation does not delete sensitive data or Plan start points.
    const pers = await record("personalisation", false);
    expect(pers.calls.some((c) => c.text.startsWith("delete from") || c.text.includes("plan_private_needs"))).toBe(false);
  });
});

describe("location gate", () => {
  const where = { city: "nairobi", lat: -1.2, lng: 36.8, planId: ME, at: "2026-12-05T18:00:00Z" };

  it("location gates distance", () => {
    // 1. A stored "no": the position is removed.
    const off = gateWhere(where, { location: false });
    expect("lat" in off).toBe(false);
    expect("lng" in off).toBe(false);
    // 2. A stored "yes": unchanged.
    expect(gateWhere(where, { location: true })).toEqual(where);
    // 3. Signed out: today's behaviour, unchanged.
    expect(gateWhere(where, { location: null })).toEqual(where);
  });

  it("never adds a position", () => {
    for (const location of [true, false, null]) {
      const out = gateWhere({ city: "nairobi" } as { city: string; lat?: number; lng?: number }, { location });
      expect("lat" in out || "lng" in out).toBe(false);
    }
  });

  it("gate keeps the rest", () => {
    // A small seeded generator, so a failure repeats (the API package has no property-test library).
    let s = 123456789;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const modes: ViewerSwitches[] = [{ location: true }, { location: false }, { location: null }];
    for (let i = 0; i < 200; i++) {
      const w: Record<string, unknown> = {};
      if (rnd() < 0.8) w.city = pick(["nairobi", "mombasa", "kisumu", ""]);
      if (rnd() < 0.6) w.planId = pick([ME, OTHER]);
      if (rnd() < 0.6) w.at = pick(["2026-12-05T18:00:00Z", new Date(Math.floor(rnd() * 1e12))]);
      if (rnd() < 0.7) w.lat = rnd() * 180 - 90;
      if (rnd() < 0.7) w.lng = rnd() * 360 - 180;
      if (rnd() < 0.5) w.page = Math.floor(rnd() * 5);
      if (rnd() < 0.5) w.filters = { categories: ["bar"], radiusKm: Math.floor(rnd() * 20) };
      const before = structuredClone(w);
      const mode = pick(modes);
      const out = gateWhere(w, mode);
      expect(w, `run ${i} input mutated`).toEqual(before);
      expect(out, `run ${i} same object`).not.toBe(w);
      const { lat, lng, ...rest } = before;
      void lat;
      void lng;
      if (mode.location === false) {
        expect(out).toEqual(rest);
        expect("lat" in out || "lng" in out).toBe(false);
      } else {
        expect(out).toEqual(before);
      }
    }
  });
});

describe("viewerSwitches", () => {
  it("signed out gives no stored answer and no query", async () => {
    const { tx, calls } = fakeTx();
    const { db, seen } = fakeDb(tx);
    expect(await viewerSwitches(db, null)).toEqual({ location: null });
    expect(calls).toHaveLength(0);
    expect(seen).toHaveLength(0);
  });

  it("location withdrawn", async () => {
    // The latest row (the query orders newest first) is a no.
    const { tx } = fakeTx({ consentRows: [{ granted: false }] });
    const { db, seen } = fakeDb(tx);
    expect(await viewerSwitches(db, ME)).toEqual({ location: false });
    expect(seen).toEqual([{ role: "authenticated", userId: ME }]);
  });

  it("location granted", async () => {
    const { tx, calls } = fakeTx({ consentRows: [{ granted: true }] });
    const { db } = fakeDb(tx);
    expect(await viewerSwitches(db, ME)).toEqual({ location: true });
    expect(calls[0]!.text).toMatch(/from public\.consents where user_id = \? and type = \? order by at desc, created_at desc limit 1/);
    expect(calls[0]!.values).toEqual([ME, "location"]);
  });

  it("signed in with no location answer is off", async () => {
    const { tx } = fakeTx({ consentRows: [] });
    const { db } = fakeDb(tx);
    expect(await viewerSwitches(db, ME)).toEqual({ location: false });
  });
});

describe("no log", () => {
  const spies: ReturnType<typeof vi.spyOn>[] = [];
  beforeEach(() => {
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      spies.push(vi.spyOn(console, m).mockImplementation(() => {}));
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    spies.length = 0;
  });

  it("no helper logs a position or a consent", async () => {
    const { tx } = fakeTx({ consentRows: [{ granted: false }] });
    const { db } = fakeDb(tx);
    await viewerSwitches(db, ME);
    await viewerSwitches(db, null);
    gateWhere({ lat: -1.2, lng: 36.8 }, { location: false });
    await syncPersonalisationCopy(tx, ME, false);
    await record("personalisation", false);
    await record("location", false);
    await record("sensitive_profile", false);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

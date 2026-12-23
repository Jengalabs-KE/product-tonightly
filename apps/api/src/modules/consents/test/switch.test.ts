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
  const inserted: { granted: boolean }[] = [];
  const tx = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ text, values });
    if (/^insert into public\.consents/.test(text)) {
      const [, type, granted, wordingVersion, surface] = values as [string, string, boolean, string, string];
      inserted.unshift({ granted });
      return [{ type, granted, wordingVersion, surface, at: new Date(0) }];
    }
    if (/^select type, granted, wording_version, surface, at from public\.consents/.test(text)) {
      // Stored answers win when given (a newer answer from another request); else what this tx inserted.
      return (opts.consentRows ?? inserted).map((r) => ({ type: "location", wordingVersion: "v1", surface: "test", at: new Date(0), ...r }));
    }
    return [];
  }) as unknown as import("../../../lib/db").Tx;
  Object.assign(tx, { json: (v: unknown) => v });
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

async function record(type: string, granted: boolean, userId = ME, consentRows?: { granted: boolean }[]) {
  const { tx, calls } = fakeTx({ consentRows });
  const { db } = fakeDb(tx);
  const out = await consentHandlers.recordConsent!({
    deps: { db },
    user: { userId },
    body: { type, granted, wordingVersion: "v1", surface: "test" },
  } as never);
  return { calls, out };
}

const onTasteProfiles = (calls: Call[]) => calls.filter((c) => c.text.includes("taste_profiles"));
/** What one answer did to the profile: the copy it wrote, or "deleted". */
const outcome = (calls: Call[]) => {
  const last = onTasteProfiles(calls).at(-1);
  return last?.text.startsWith("delete from public.taste_profiles") ? "deleted" : last?.values[0];
};

describe("personalisation copy", () => {
  it("no answer is off", () => {
    expect(personalisationCopy(null)).toBe(false);
    expect(personalisationCopy(undefined)).toBe(false);
  });

  it("each request writes the copy for its own answer", async () => {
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
      // The same list through the handler: the last request writes the copy, or deletes the profile on a no.
      let written: unknown = undefined;
      for (const granted of answers) {
        const { calls } = await record("personalisation", granted);
        written = outcome(calls);
      }
      if (answers.length) expect(written, JSON.stringify(answers)).toBe(copy || "deleted");
    }
  });

  it("the copy follows the latest stored answer, not the row just inserted", async () => {
    // This request says yes, but a newer stored answer (another request) is no: the profile goes.
    const a = await record("personalisation", true, ME, [{ granted: false }]);
    expect(outcome(a.calls)).toBe("deleted");
    const b = await record("personalisation", false, ME, [{ granted: true }]);
    expect(outcome(b.calls)).toBe(true);
  });

  it("the person's answers are locked, then read, before the taste list and the profile are deleted (one fake tx saw all)", async () => {
    const { calls, out } = await record("personalisation", false);
    const texts = calls.map((c) => c.text);
    const lockAt = texts.findIndex((t) => t.startsWith("select pg_advisory_xact_lock"));
    const insertAt = texts.findIndex((t) => t.startsWith("insert into public.consents"));
    const readAt = texts.findIndex((t) => t.startsWith("select type, granted"));
    const listAt = texts.findIndex((t) => t.startsWith("select ranking.refresh_taste_neighbours"));
    const updateAt = texts.findIndex((t) => t.startsWith("delete from public.taste_profiles"));
    expect([lockAt, insertAt, readAt, listAt, updateAt]).toEqual([0, 1, 2, 3, 4]);
    expect(calls[updateAt]!.values).toEqual([ME]);
    expect(out).toMatchObject({ consent: { type: "personalisation", granted: false } });
  });

  it("saying yes writes true", async () => {
    const { calls } = await record("personalisation", true);
    expect(onTasteProfiles(calls)).toHaveLength(1);
    expect(onTasteProfiles(calls)[0]!.values[0]).toBe(true);
  });

  it("every answer takes its own lock before it is stored", async () => {
    for (const type of ["location", "contacts", "sensitive_profile", "marketing"]) {
      for (const granted of [true, false]) {
        const { calls } = await record(type, granted);
        const lockAt = calls.findIndex((c) => c.text.startsWith("select pg_advisory_xact_lock(") && c.values[0] === `${type}:${ME}`);
        const insertAt = calls.findIndex((c) => c.text.startsWith("insert into public.consents"));
        expect(lockAt, `${type} ${granted}`).toBeGreaterThanOrEqual(0);
        expect(lockAt, `${type} ${granted}`).toBeLessThan(insertAt);
      }
    }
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
    const [gone] = onTasteProfiles(calls);
    expect(gone!.values).toEqual([OTHER]);
    expect(gone!.text).toMatch(/where user_id = \?$/);
  });

  it("a deadlock is tried again; any other error is not", async () => {
    const run = async (code: string, failures: number) => {
      const { tx } = fakeTx();
      let tries = 0;
      const db = {
        service: async (_: string, fn: (t: typeof tx) => Promise<unknown>) => {
          if (++tries <= failures) throw Object.assign(new Error("made up"), { code });
          return fn(tx);
        },
      };
      const out = consentHandlers.recordConsent!({ deps: { db }, user: { userId: ME }, body: { type: "location", granted: false, wordingVersion: "v1", surface: "test" } } as never);
      return { ok: await Promise.resolve(out).then(() => true, () => false), tries };
    };
    expect(await run("40P01", 2)).toEqual({ ok: true, tries: 3 });
    expect(await run("40P01", 99)).toEqual({ ok: false, tries: 6 });
    expect(await run("23505", 1)).toEqual({ ok: false, tries: 1 });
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
    expect(pers.calls.filter((c) => c.text.startsWith("delete from")).map((c) => c.text)).toEqual(["delete from public.taste_profiles where user_id = ?"]);
    expect(pers.calls.some((c) => c.text.includes("plan_private_needs"))).toBe(false);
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

describe("location gate: a chosen point is not a device position", () => {
  const base = { city: "nairobi", lat: -1.26, lng: 36.8 };

  it("location off keeps an area or map_pick point", () => {
    for (const pointFrom of ["area", "map_pick"]) {
      for (const location of [false] as const) {
        const out = gateWhere({ ...base, pointFrom }, { location });
        expect(out, pointFrom).toEqual(base);
      }
    }
  });

  it("location off or never answered drops a device or unmarked point", () => {
    // "Never answered" reads as `location: false` in viewerSwitches (tested below).
    for (const w of [{ ...base, pointFrom: "device" }, { ...base }, { ...base, pointFrom: undefined }, { ...base, pointFrom: "gps" }]) {
      const out = gateWhere(w, { location: false });
      expect("lat" in out || "lng" in out, JSON.stringify(w)).toBe(false);
      expect(out.city).toBe("nairobi");
    }
  });

  it("location yes and signed out pass every point; the marker is never passed on", () => {
    for (const pointFrom of ["device", "area", "map_pick", undefined]) {
      for (const location of [true, null] as const) {
        const out = gateWhere({ ...base, pointFrom }, { location });
        expect(out).toEqual(base);
        expect("pointFrom" in out).toBe(false);
      }
    }
    expect("pointFrom" in gateWhere({ ...base, pointFrom: "area" }, { location: false })).toBe(false);
    expect("pointFrom" in gateWhere({ ...base, pointFrom: "device" }, { location: false })).toBe(false);
  });
});

describe("search and getFeed handlers: what reaches ranking", () => {
  const calls: { kind: string; viewer: unknown; req: Record<string, unknown> }[] = [];
  let discoveryHandlers: typeof import("../../places/discovery").discoveryHandlers;

  beforeEach(async () => {
    calls.length = 0;
    vi.resetModules();
    vi.doMock("../../../../../../packages/ranking/src/index", async (importOriginal) => ({
      ...(await importOriginal<typeof import("../../../../../../packages/ranking/src/index")>()),
      HashingEmbedder: class {},
      createRanking: () => ({
        search: async (viewer: unknown, req: Record<string, unknown>) => {
          calls.push({ kind: "search", viewer, req });
          return { results: [] };
        },
        feed: async (viewer: unknown, _feed: string, req: Record<string, unknown>) => {
          calls.push({ kind: "feed", viewer, req });
          return { items: [] };
        },
      }),
    }));
    ({ discoveryHandlers } = await import("../../places/discovery"));
  });
  afterEach(() => {
    vi.doUnmock("../../../../../../packages/ranking/src/index");
    vi.resetModules();
  });

  async function run(which: "search" | "getFeed", query: Record<string, unknown>, answer: boolean | null, signedIn = true) {
    const { tx } = fakeTx({ consentRows: answer === null ? [] : [{ granted: answer }] });
    const { db } = fakeDb(tx);
    const deps = { db, limiter: { hit: async () => undefined } };
    await discoveryHandlers[which]!({
      deps,
      auth: signedIn ? { userId: ME } : null,
      params: { feed: "nearby" },
      query,
    } as never);
    return calls.at(-1)!;
  }

  for (const which of ["search", "getFeed"] as const) {
    it(`${which}: location no plus area or map_pick keeps lat and lng`, async () => {
      for (const pointFrom of ["area", "map_pick"]) {
        for (const answer of [false, null]) {
          const c = await run(which, { lat: -1.26, lng: 36.8, pointFrom }, answer);
          expect(c.req, `${pointFrom} ${answer}`).toMatchObject({ lat: -1.26, lng: 36.8 });
        }
      }
    });

    it(`${which}: location no or unanswered plus a device or unmarked point drops lat and lng`, async () => {
      for (const q of [{ lat: -1.26, lng: 36.8, pointFrom: "device" }, { lat: -1.26, lng: 36.8 }]) {
        for (const answer of [false, null]) {
          const c = await run(which, q, answer);
          expect(c.req.lat).toBeUndefined();
          expect(c.req.lng).toBeUndefined();
        }
      }
    });

    it(`${which}: location yes and signed out pass every point`, async () => {
      for (const pointFrom of ["device", "area", "map_pick", undefined]) {
        const yes = await run(which, { lat: -1.26, lng: 36.8, pointFrom }, true);
        expect(yes.req).toMatchObject({ lat: -1.26, lng: 36.8 });
        const out = await run(which, { lat: -1.26, lng: 36.8, pointFrom }, null, false);
        expect(out.req).toMatchObject({ lat: -1.26, lng: 36.8 });
        expect(out.viewer).toBeNull();
      }
    });

    it(`${which}: the marker never reaches ranking`, async () => {
      for (const pointFrom of ["device", "area", "map_pick"]) {
        for (const answer of [true, false]) {
          const c = await run(which, { lat: -1.26, lng: 36.8, pointFrom }, answer);
          expect(JSON.stringify(c.req)).not.toMatch(/pointFrom|map_pick|"area"|"device"/);
        }
      }
    });
  }

  it("logs nothing, position included", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await run("search", { lat: -1.26, lng: 36.8, pointFrom: "area" }, false);
    await run("getFeed", { lat: -1.26, lng: 36.8, pointFrom: "device" }, false);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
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

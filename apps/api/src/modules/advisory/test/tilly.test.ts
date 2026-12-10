import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CBD, E_CBD, E_WEST, P_CBD, P_KILI, P_WEST, PLACE_NAME, WESTLANDS, adv, fakeDeps, ranked } from "./fake";

/**
 * Tilly's paths with a fake database (ps30): the Ask catalogue (search, a named record, events,
 * find_things for a named hidden area), Tilly's picks for a plan and "Let Tilly pick". B25's ranking,
 * the plan engine's database reads and the engine's scoring are stubbed; the advisory reads are real
 * code on the fake database.
 */

// The dates below are fixed, so the clock is too: without this they slip into the past.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T09:00:00.000Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

const rankingRows = vi.hoisted(() => ({ search: [] as unknown[] }));
vi.mock("../../../../../../packages/ranking/src/index", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  HashingEmbedder: class {},
  createRanking: () => ({
    search: async () => ({ results: rankingRows.search, understood: {}, hasMore: false, tookMs: 1 }),
    feed: async () => ({ items: [], page: 0, hasMore: false, tookMs: 1 }),
  }),
}));

const OUTING = new Date("2026-12-10T16:00:00.000Z"); // 19:00 on the protest day, Nairobi
vi.mock("../../plans/engine", async (orig) => ({
  ...(await orig<typeof import("../../plans/engine")>()),
  lockPlanRow: async () => ({ citySlug: "nairobi", areaId: null, aStart: new Date("2026-12-10T16:00:00.000Z"), aEnd: new Date("2026-12-10T19:00:00.000Z"), wStart: null, wEnd: null }),
  loadPlanState: async (_tx: unknown, _plan: string, o: { placesFor?: string[] }) => ({
    places: (o.placesFor ?? []).map((id) => ({ id })), profiles: [], plan: {}, credits: [], now: 0,
    row: { status: "voting", organiserId: "x" }, pool: [], poolRows: [], votes: [],
  }),
}));
vi.mock("@tonightly/huddle-engine", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  scoreAll: (s: { pitches: { placeId: string }[] }) => ({
    scores: s.pitches.map((p) => ({ placeId: p.placeId, name: PLACE_NAME[p.placeId] ?? "Test", eligible: true, score: 1, failures: [], unknowns: [], members: [], travel: { longest: Infinity } })),
  }),
}));
const runtime = vi.hoisted(() => ({ rt: null as unknown }));
vi.mock("../../ask/runtime", () => ({ askRuntime: async () => runtime.rt }));

const { DbCatalog } = await import("../../ask/catalog");
const { suggestPorts } = await import("../../ask/suggest");
const { proposeTillyPick } = await import("../../plans/tilly-pick");
const { placeHiddenAt } = await import("../apply");

const WARN_MSG = "Made-up march nearby: expect slow traffic.";
const ADVISORIES = [adv("1", CBD, "hide", "2026-12-10"), adv("2", WESTLANDS, "warn", "2026-12-10", "2026-12-10", WARN_MSG)];

function catalogWith(opts: Parameters<typeof fakeDeps>[0] = { advisories: ADVISORIES }) {
  const env = fakeDeps(opts);
  const catalog = new DbCatalog(env.deps, { clock: { now: () => OUTING } });
  return { ...env, catalog };
}

beforeEach(() => {
  // As B25 returns them, with a category: the one engine offers going-out places only.
  rankingRows.search = [P_CBD, P_WEST, P_KILI].map((id) => ranked("place", id, { category: "food" }));
});

describe("area lookup (finding 5)", () => {
  it("asks the database for each place's and event's area through the shared fallback (polygon when there is no place or area)", async () => {
    const { deps, calls } = fakeDeps({ advisories: ADVISORIES });
    const { areasFor } = await import("../store");
    await areasFor(deps, [P_CBD], [E_CBD]);
    const sql = calls.map((c) => c.text).find((t) => /'place:' \|\| p\.id/.test(t))!;
    expect(sql).toMatch(/private\.place_area\(p\.id\)/);
    expect(sql).toMatch(/private\.event_area\(e\.id\)/);
    // No join to the place table for the event: an event with no place must still get its area.
    expect(sql).not.toMatch(/left join public\.places/);
  });
});

describe("the finder's hooks (ps30 fix 1)", () => {
  const WINDOW = { from: OUTING, to: new Date("2026-12-10T20:00:00.000Z") };

  it("optionAllowed: a hidden area's place and a live find in it are out; a warned one carries the message", async () => {
    const { catalog } = catalogWith();
    expect(await catalog.optionAllowed({ refId: P_CBD, origin: "database", kind: "place" }, WINDOW)).toEqual({ allowed: false, notices: [] });
    expect(await catalog.optionAllowed({ refId: P_WEST, origin: "database", kind: "place" }, WINDOW)).toEqual({ allowed: true, notices: [WARN_MSG] });
    expect(await catalog.optionAllowed({ refId: P_KILI, origin: "database", kind: "place" }, WINDOW)).toEqual({ allowed: true, notices: [] });
    expect((await catalog.optionAllowed({ refId: "live:x", origin: "live", kind: "place", area: "CBD" }, WINDOW)).allowed).toBe(false);
    expect((await catalog.optionAllowed({ refId: "live:y", origin: "live", kind: "event", area: "Kilimani", startsAt: OUTING.toISOString() }, WINDOW)).allowed).toBe(true);
  });

  it("optionAllowed: an event is judged on its own start, not the window's", async () => {
    const { catalog } = catalogWith();
    const other = { from: new Date("2026-12-12T10:00:00.000Z"), to: new Date("2026-12-12T20:00:00.000Z") };
    expect((await catalog.optionAllowed({ refId: E_CBD, origin: "database", kind: "event", startsAt: OUTING.toISOString() }, other)).allowed).toBe(false);
    expect((await catalog.optionAllowed({ refId: E_CBD, origin: "database", kind: "event", startsAt: "2026-12-12T16:00:00.000Z" }, other)).allowed).toBe(true);
  });

  it("optionAllowed: a failed read lets the option through and is logged", async () => {
    const { catalog, logs } = catalogWith({ advisories: ADVISORIES, failAdvisories: true });
    expect(await catalog.optionAllowed({ refId: P_CBD, origin: "database", kind: "place" }, WINDOW)).toEqual({ allowed: true, notices: [] });
    expect(logs.some((l) => l.msg === "advisory.read_failed")).toBe(true);
  });

  it("hiddenArea: only when every named area is hidden on every day; says why and offers others", async () => {
    const { catalog } = catalogWith();
    const h = await catalog.hiddenArea(["CBD"], WINDOW);
    expect(h?.sentence).toBe(`I'm leaving CBD out that day. ${ADVISORIES[0]!.message} Try Westlands or Kilimani instead.`);
    expect(await catalog.hiddenArea(["CBD", "Westlands"], WINDOW)).toBeUndefined();
    expect(await catalog.hiddenArea(["CBD"], { from: OUTING, to: new Date("2026-12-13T20:00:00.000Z") })).toBeUndefined();
  });

  it("advisoryVersion changes when an advisory is raised or lifted, and with the day", async () => {
    const none = await catalogWith({ advisories: [] }).catalog.advisoryVersion();
    const one = await catalogWith({ advisories: [ADVISORIES[0]!] }).catalog.advisoryVersion();
    const two = await catalogWith().catalog.advisoryVersion();
    const lifted = await catalogWith({ advisories: [{ ...ADVISORIES[0]!, liftedAt: new Date() }] }).catalog.advisoryVersion();
    expect(new Set([none, one, two]).size).toBe(3);
    expect(lifted).toBe(none);
    expect(none.startsWith("2026-12-10|")).toBe(true);
  });

  it("a failed version read is logged and thrown (the finder then skips its saved answers)", async () => {
    const { catalog, logs } = catalogWith({ advisories: ADVISORIES, failAdvisories: true });
    await expect(catalog.advisoryVersion()).rejects.toThrow();
    expect(logs.some((l) => l.msg === "advisory.read_failed" && l.fields?.where === "ask:cache")).toBe(true);
  });

  it("a warned event shows the message as a notice, with a venue and with none; a hidden one goes", async () => {
    const { deps, catalog } = catalogWith();
    const { adviseTillyEvents } = await import("../apply");
    const noVenue = await adviseTillyEvents(deps, "t", [{ id: E_WEST, start: OUTING.toISOString() }, { id: E_CBD, start: OUTING.toISOString() }]);
    expect(noVenue.map((e) => [e.id, (e as { notices?: string[] }).notices])).toEqual([[E_WEST, [WARN_MSG]]]);
    rankingRows.search = [ranked("event", E_WEST)];
    const withVenue = await catalog.searchEvents({ city: "Nairobi", from: "2026-12-10T12:00:00Z", to: "2026-12-10T21:00:00Z" });
    expect(withVenue.data[0]!.notices).toContain(WARN_MSG);
  });
});

describe("Ask (Tilly's catalogue)", () => {
  it("search: the hidden area's places go; a warned place keeps its place with the message as a notice", async () => {
    const { catalog } = catalogWith();
    const r = await catalog.search({ city: "Nairobi" }, OUTING);
    expect(r.data.map((p) => p.id)).toEqual([P_WEST, P_KILI]);
    expect(r.data[0]!.notices).toContain(WARN_MSG);
    expect(r.data[1]!.notices ?? []).not.toContain(WARN_MSG);
  });

  it("a record the person named is never dropped: it opens with the advisory as a notice", async () => {
    const { catalog } = catalogWith();
    const p = await catalog.get(P_CBD);
    expect(p?.id).toBe(P_CBD);
    expect(p?.notices).toContain(ADVISORIES[0]!.message);
  });

  // Finding 6: a window of several days is checked on every Nairobi day it covers.
  const THU_TO_SUN = { from: new Date("2026-12-10T16:00:00.000Z"), to: new Date("2026-12-13T21:00:00.000Z") };
  const SAT_HIDE = adv("3", CBD, "hide", "2026-12-12");

  it("a weekend window with a hide on one later day keeps the place, with the message", async () => {
    const { catalog } = catalogWith({ advisories: [SAT_HIDE] });
    const r = await catalog.search({ city: "Nairobi" }, THU_TO_SUN);
    expect(r.data.map((p) => p.id)).toEqual([P_CBD, P_WEST, P_KILI]);
    expect(r.data[0]!.notices).toContain(SAT_HIDE.message);
  });

  it("hidden on every day the window covers: dropped", async () => {
    const { catalog } = catalogWith({ advisories: [adv("3", CBD, "hide", "2026-12-10", "2026-12-13")] });
    const r = await catalog.search({ city: "Nairobi" }, THU_TO_SUN);
    expect(r.data.map((p) => p.id)).toEqual([P_WEST, P_KILI]);
  });

  it("'next week' is not judged on today: a hide today only does not touch it, and the older path's window arrives with the query", async () => {
    const { catalog } = catalogWith({ advisories: [adv("3", CBD, "hide", "2026-12-10")] });
    const nextWeek = { from: "2026-12-14T00:00:00+03:00", to: "2026-12-20T23:59:00+03:00" };
    const r = await catalog.search({ city: "Nairobi", window: nextWeek });
    expect(r.data.map((p) => p.id)).toEqual([P_CBD, P_WEST, P_KILI]);
    expect(r.data[0]!.notices ?? []).toEqual([]);
    // The same window on the protest day itself is judged on that day.
    const today = await catalog.search({ city: "Nairobi", window: { from: "2026-12-10T16:00:00Z", to: "2026-12-10T20:00:00Z" } });
    expect(today.data.map((p) => p.id)).toEqual([P_WEST, P_KILI]);
  });

  it("a night that runs to 05:00 is judged on the evening's day", async () => {
    const { catalog } = catalogWith({ advisories: [adv("3", CBD, "hide", "2026-12-10")] });
    const r = await catalog.search({ city: "Nairobi", window: { from: "2026-12-10T14:00:00Z", to: "2026-12-11T02:00:00Z" } });
    expect(r.data.map((p) => p.id)).toEqual([P_WEST, P_KILI]);
  });

  it("asking by name for an area hidden on only one of several days is not refused", async () => {
    const { catalog } = catalogWith({ advisories: [SAT_HIDE] });
    const reply = await catalog.findThings({ city: "nairobi", window: "weekend", where: { areas: ["cbd"] }, kinds: ["place"], categories: ["food"], source: "tilly", limit: 8 } as never);
    expect(reply.empty?.sentence ?? "").not.toMatch(/leaving CBD out/);
  });

  it("events: each on its own day; the protest-day event in the hidden area goes", async () => {
    rankingRows.search = [ranked("event", E_CBD), ranked("event", E_WEST)];
    const { catalog } = catalogWith();
    const r = await catalog.searchEvents({ city: "Nairobi", from: "2026-12-10T12:00:00Z", to: "2026-12-10T21:00:00Z" });
    expect(r.data.map((e) => e.id)).toEqual([E_WEST]);
  });

  it("asking by name for a hidden area: Tilly says why and offers other areas, and the closest things carry the reason", async () => {
    const { catalog } = catalogWith();
    const reply = await catalog.findThings({ city: "nairobi", window: "day", date: "2026-12-10", where: { areas: ["cbd"] }, kinds: ["place"], categories: ["food"], source: "tilly", limit: 8 } as never);
    expect(reply.cards).toEqual([]);
    expect(reply.empty?.sentence).toBe(`I'm leaving CBD out that day. ${ADVISORIES[0]!.message} Try Westlands or Kilimani instead.`);
    const closest = reply.empty?.closest ?? [];
    expect(closest.map((c) => c.id)).not.toContain(P_CBD);
    expect(closest.length).toBeGreaterThan(0);
    for (const c of closest) expect(c.reasons[0]).toEqual({ code: "area_advisory", sentence: `CBD: ${ADVISORIES[0]!.message}` });
  });

  it("if the advisory read fails, Tilly still answers, unchanged, and the failure is logged", async () => {
    const { catalog, logs } = catalogWith({ advisories: ADVISORIES, failAdvisories: true });
    const r = await catalog.search({ city: "Nairobi" }, OUTING);
    expect(r.data.map((p) => p.id)).toEqual([P_CBD, P_WEST, P_KILI]);
    expect(logs.some((l) => l.msg === "advisory.read_failed" && l.fields?.where === "ask:places")).toBe(true);
  });
});

describe("Tilly's picks for a plan", () => {
  it("leaves the hidden area out at the plan's time and flags the warned place", async () => {
    const { deps, catalog } = catalogWith();
    const picks = await suggestPorts(deps, catalog, "00000000-0000-4000-8000-000000000a11").rankCandidates("00000000-0000-4000-8000-000000000001", "picks");
    expect(picks.map((c) => c.id).sort()).toEqual([P_WEST, P_KILI].sort());
    expect(picks.find((c) => c.id === P_WEST)?.publicFlags).toContain(WARN_MSG);
    expect(picks.find((c) => c.id === P_KILI)?.publicFlags).toEqual([]);
  });
});

describe("Let Tilly pick", () => {
  const body = (areaId?: string) => ({
    occasion: "dinner", planDate: "2026-12-10", proposedWindow: { start: OUTING.toISOString(), end: "2026-12-10T19:00:00.000Z" }, areaId,
  });

  it("the chosen area hidden that day: nothing, with the reason and other areas", async () => {
    const { deps, catalog } = catalogWith();
    runtime.rt = { catalog };
    const createPlan = vi.fn();
    const r = await proposeTillyPick(deps, "00000000-0000-4000-8000-000000000a11", body(CBD) as never, createPlan);
    expect(r).toEqual({ kind: "nothing", message: `I'm leaving CBD out that day. ${ADVISORIES[0]!.message} Try Westlands or Kilimani instead.` });
    expect(createPlan).not.toHaveBeenCalled();
  });

  it("no area chosen: never the hidden area's place; a warned pick says the message", async () => {
    const { deps, catalog } = catalogWith();
    runtime.rt = { catalog };
    const r = await proposeTillyPick(deps, "00000000-0000-4000-8000-000000000a11", body() as never, async () => "00000000-0000-4000-8000-0000000f0009");
    expect(r.kind).toBe("proposal");
    if (r.kind !== "proposal") return;
    expect(r.place.id).not.toBe(P_CBD);
    expect(r.place.id).toBe(P_WEST);
    expect(r.why).toContain(WARN_MSG);
  });

  it("confirming re-checks: a place whose area became hidden is not confirmed", async () => {
    const { deps } = fakeDeps({ advisories: ADVISORIES });
    expect(await placeHiddenAt(deps, "test", P_CBD, OUTING)).toBe(true);
    expect(await placeHiddenAt(deps, "test", P_WEST, OUTING)).toBe(false);
  });
});

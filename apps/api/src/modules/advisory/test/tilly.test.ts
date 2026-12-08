import { beforeEach, describe, expect, it, vi } from "vitest";
import { CBD, E_CBD, E_WEST, P_CBD, P_KILI, P_WEST, PLACE_NAME, WESTLANDS, adv, fakeDeps, ranked } from "./fake";

/**
 * Tilly's paths with a fake database (ps30): the Ask catalogue (search, a named record, events,
 * find_things for a named hidden area), Tilly's picks for a plan and "Let Tilly pick". B25's ranking,
 * the plan engine's database reads and the engine's scoring are stubbed; the advisory reads are real
 * code on the fake database.
 */

const rankingRows = vi.hoisted(() => ({ search: [] as unknown[] }));
vi.mock("../../../../../../packages/ranking/src/index", () => ({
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
  rankingRows.search = [ranked("place", P_CBD), ranked("place", P_WEST), ranked("place", P_KILI)];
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

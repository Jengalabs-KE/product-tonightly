import { beforeEach, describe, expect, it, vi } from "vitest";
import { CBD, E_CBD, E_WEST, P_CBD, P_KILI, P_WEST, WESTLANDS, adv, fakeDeps, ranked } from "./fake";

/**
 * Search, feeds, the events list and GET /advisories with a fake database (ps30). B25's ranking is
 * replaced by a stub that returns fixed rows; the advisories, areas and places come from ./fake.
 */

const rankingRows = vi.hoisted(() => ({ search: [] as unknown[], feed: [] as unknown[] }));
vi.mock("../../../../../../packages/ranking/src/index", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  HashingEmbedder: class {},
  createRanking: () => ({
    search: async () => ({ results: rankingRows.search, understood: { text: "", areaIds: [], areas: [], categories: [], boostCategories: [], subcategories: [], tags: [], diets: [], corrections: [] }, hasMore: true, tookMs: 1 }),
    feed: async (_v: unknown, feed: string) => ({ feed, items: rankingRows.feed, page: 0, hasMore: true, tookMs: 1 }),
  }),
}));
vi.mock("../../buzz/read", () => ({ buzzForDetail: async () => null }));

const { discoveryHandlers } = await import("../../places/discovery");
const { placeHandlers } = await import("../../places/routes");
const { advisoryHandlers } = await import("../routes");

const PROTEST_DAY = "2026-12-10";
const EVENING = "2026-12-10T16:00:00.000Z"; // 19:00 in Nairobi
const HIDE = adv("1", CBD, "hide", PROTEST_DAY);
const WARN = adv("2", WESTLANDS, "warn", PROTEST_DAY, PROTEST_DAY, "Made-up march nearby: expect slow traffic.");

type AnyHandler = (ctx: Record<string, unknown>) => Promise<Record<string, unknown>>;
const call = (h: unknown, ctx: Record<string, unknown>) => (h as AnyHandler)(ctx);

beforeEach(() => {
  rankingRows.search = [ranked("place", P_CBD), ranked("place", P_WEST), ranked("event", E_CBD, { starts_at: "2026-12-10T17:00:00Z" }), ranked("place", P_KILI)];
  rankingRows.feed = [
    { ...ranked("place", P_CBD), reason: {}, mix: {} },
    { ...ranked("deal", "00000000-0000-4000-8000-0000000f0001", { place_id: P_WEST }), reason: {}, mix: {} },
    { ...ranked("list", "00000000-0000-4000-8000-0000000f0002"), reason: {}, mix: {} },
  ];
});

describe("search", () => {
  it("leaves out the hidden area's places and events, notes the warned ones, and lists the advisories", async () => {
    const { deps } = fakeDeps({ advisories: [HIDE, WARN] });
    const r = await call(discoveryHandlers.search, { deps, auth: null, query: { at: EVENING, city: "nairobi", limit: 20, offset: 0 } });
    const results = r.results as ReturnType<typeof ranked>[];
    expect(results.map((x) => x.id)).toEqual([P_WEST, P_KILI]);
    expect(results[0]!.flags).toContain("advisory:warn");
    expect((results[0]!.display.advisory as { message: string }).message).toBe(WARN.message);
    expect(results[1]!.flags).not.toContain("advisory:warn");
    // A short page: hasMore stays as ranking said, so the next page (offset + limit) skips nothing.
    expect(r.hasMore).toBe(true);
    expect((r.advisories as { areaId: string; level: string }[]).map((a) => [a.areaId, a.level])).toEqual([[CBD, "hide"], [WESTLANDS, "warn"]]);
  });

  it("on another day the places stay; an event still counts on its own day", async () => {
    const { deps } = fakeDeps({ advisories: [HIDE, WARN] });
    const r = await call(discoveryHandlers.search, { deps, auth: null, query: { at: "2026-12-12T16:00:00.000Z", limit: 20, offset: 0 } });
    // The CBD event starts on the protest day, so it is left out whatever day the search is for.
    expect((r.results as { id: string }[]).map((x) => x.id)).toEqual([P_CBD, P_WEST, P_KILI]);
    expect(r.advisories).toEqual([]);
  });

  it("if the advisory read fails, search still answers, unchanged, and the failure is logged", async () => {
    const { deps, logs } = fakeDeps({ advisories: [HIDE], failAdvisories: true });
    const r = await call(discoveryHandlers.search, { deps, auth: null, query: { at: EVENING, limit: 20, offset: 0 } });
    expect((r.results as unknown[]).length).toBe(4);
    expect(logs).toContainEqual(expect.objectContaining({ level: "error", msg: "advisory.read_failed", fields: expect.objectContaining({ where: "search" }) }));
  });

  it("only reads: no statement writes anything", async () => {
    const { deps, calls } = fakeDeps({ advisories: [HIDE, WARN] });
    await call(discoveryHandlers.search, { deps, auth: null, query: { at: EVENING, limit: 20, offset: 0 } });
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c.text).not.toMatch(/\b(insert|update|delete)\b/i);
  });
});

describe("feeds", () => {
  it("a deal in the hidden area goes with its place; a warned one stays noted; a list stays", async () => {
    const { deps } = fakeDeps({ advisories: [HIDE, WARN] });
    const r = await call(discoveryHandlers.getFeed, { deps, auth: null, params: { feed: "for_you" }, query: { at: EVENING, page: 0 } });
    const items = r.items as ReturnType<typeof ranked>[];
    expect(items.map((i) => i.kind)).toEqual(["deal", "list"]);
    expect(items[0]!.flags).toContain("advisory:warn");
    expect(r.hasMore).toBe(true);
    expect((r.advisories as unknown[]).length).toBe(2);
  });
});

describe("the events list", () => {
  it("each event on its own day: the protest-day event in the hidden area goes; the other day's stays", async () => {
    const { deps } = fakeDeps({
      advisories: [HIDE, adv("3", WESTLANDS, "warn", "2026-12-11", "2026-12-11", "Made-up road works next day.")],
      events: [
        { id: E_CBD, startsAt: new Date("2026-12-10T17:00:00Z"), placeId: P_CBD, title: "Test gig in CBD" },
        { id: E_WEST, startsAt: new Date("2026-12-11T17:00:00Z"), placeId: P_WEST, title: "Test gig in Westlands" },
      ],
    });
    const r = await call(placeHandlers.listEvents, { deps, auth: null, query: { from: "2026-12-09T00:00:00Z", to: "2026-12-14T00:00:00Z", limit: 30 } });
    const events = r.events as { id: string; advisory?: { message: string } }[];
    expect(events.map((e) => e.id)).toEqual([E_WEST]);
    expect(events[0]!.advisory?.message).toBe("Made-up road works next day.");
    expect((r.advisories as unknown[]).length).toBe(2);
  });
});

describe("a place's own page", () => {
  it("still opens in a hidden area, unchanged (no advisory read at all)", async () => {
    const { deps, calls } = fakeDeps({ advisories: [HIDE] });
    const r = await call(placeHandlers.getPlace, { deps, auth: null, params: { placeId: P_CBD } });
    expect((r.place as { id: string }).id).toBe(P_CBD);
    expect(calls.some((c) => /area_advisories/.test(c.text))).toBe(false);
  });
});

describe("GET /advisories", () => {
  it("lists the ones on at that moment, never who raised them", async () => {
    const { deps } = fakeDeps({ advisories: [HIDE, WARN, adv("4", CBD, "warn", "2026-12-20")] });
    const r = await call(advisoryHandlers.listAdvisories, { deps, auth: null, query: { at: EVENING } });
    const list = r.advisories as Record<string, unknown>[];
    expect(list.map((a) => a.level)).toEqual(["hide", "warn"]);
    expect(list[0]).toEqual({ id: HIDE.id, areaId: CBD, areaName: "CBD", cityId: expect.any(String), level: "hide", message: HIDE.message, firstDay: PROTEST_DAY, lastDay: PROTEST_DAY });
    expect(r.at).toBe(EVENING);
  });

  it("a lifted advisory is gone from the next request", async () => {
    const lifted = { ...HIDE, liftedAt: new Date("2026-12-10T08:00:00Z") };
    const { deps } = fakeDeps({ advisories: [lifted] });
    const r = await call(advisoryHandlers.listAdvisories, { deps, auth: null, query: { at: EVENING } });
    expect(r.advisories).toEqual([]);
  });
});

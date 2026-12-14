/** No database. The Today route: row order by clock, empty states, consent, everyday and started cards. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const feedFor = vi.fn();
const trendingFeed = vi.fn();
const switches = vi.fn();
vi.mock("../src/modules/places/discovery", () => ({ feedFor: (...a: unknown[]) => feedFor(...a) }));
vi.mock("../src/modules/places/trending", () => ({ trendingFeed: (...a: unknown[]) => trendingFeed(...a) }));
vi.mock("../src/modules/consents/switch", async (orig) => ({
  ...(await orig<typeof import("../src/modules/consents/switch")>()),
  viewerSwitches: (...a: unknown[]) => switches(...a),
}));

const deps = {
  log: { warn: vi.fn() },
  db: { asCaller: async () => [{ id: "city-1" }], asUser: async () => [] },
};
const place = (id: string, over: Record<string, unknown> = {}) => ({
  kind: "place", id, flags: [], match: { score: 80, reason: "Open now", signals: {} },
  display: { name: `P ${id}`, area: "Westlands", category: "bar", rating: 4.6, take_count: 40, ...over },
});
const event = (id: string, startsAt: string) => ({
  kind: "event", id, flags: [], match: null, display: { title: `E ${id}`, area: "Kilimani", category: "music", starts_at: startsAt },
});
type Card = { id: string; match: unknown; facts: unknown[]; priceFromKes: number | null };
type Row = { key: string; cards: Card[]; empty: string | null; failed: boolean };
type Out = { chip: string; chips: { label: string }[]; rows: Row[]; personal: boolean; [k: string]: unknown };
const run = async (query: Record<string, unknown>, userId: string | null = null) => {
  const { todayHandlers } = await import("../src/modules/places/today");
  return todayHandlers.getToday!({ deps, auth: userId ? { userId } : null, query } as never) as Promise<Out>;
};
const feeds = (by: Record<string, unknown[]>) =>
  feedFor.mockImplementation(async (_d: unknown, _v: unknown, name: string) => ({ items: by[name] ?? [], advisories: [] }));

beforeEach(() => {
  vi.clearAllMocks();
  switches.mockResolvedValue({ location: true });
  trendingFeed.mockResolvedValue([]);
  feeds({});
});

describe("GET /today", () => {
  it("at 6pm puts trending near you first, with the chips", async () => {
    const r = await run({ at: "2026-12-10T15:00:00Z" }); // 18:00 Nairobi, Thursday
    expect(r.chip).toBe("tonight");
    expect(r.rows[0].key).toBe("trending_near");
    expect(r.chips.map((c: { label: string }) => c.label)).toContain("Late night");
  });

  it("late at night puts open right now first and asks for that feed", async () => {
    const r = await run({ at: "2026-12-10T20:30:00Z" }); // 23:30 Nairobi
    expect(r.chip).toBe("late");
    expect(r.rows[0].key).toBe("right_now");
    expect(feedFor.mock.calls.some((c) => c[2] === "right_now")).toBe(true);
  });

  it("a row with no data shows its empty line and no cards or numbers", async () => {
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    for (const row of r.rows) {
      if (row.key === "visited" || row.key === "want_to_go") continue;
      expect(row.cards).toEqual([]);
      expect(row.empty).toEqual(expect.any(String));
      expect(row.failed).toBe(false);
    }
  });

  it("shows engine match and reason on a card, and only real facts", async () => {
    feeds({ for_you: [place("a")], nearby: [place("a")] });
    const r = await run({ at: "2026-12-10T08:00:00Z" });
    const card = r.rows.find((x: Row) => x.key === "picks")!.cards[0];
    expect(card.match).toEqual({ score: 80, reason: "Open now", signals: {} });
    expect(card.facts).toEqual([]);
    expect(card.priceFromKes).toBeNull();
  });

  it("does not show everyday places by default", async () => {
    feeds({ for_you: [place("shop", { category: "other" }), place("bar1")] });
    const r = await run({ at: "2026-12-10T08:00:00Z" });
    const ids = r.rows.find((x: Row) => x.key === "picks")!.cards.map((c: Card) => c.id);
    expect(ids).toEqual(["bar1"]);
  });

  it("does not show an event that has started", async () => {
    feeds({ events_tonight: [event("old", "2026-12-10T14:00:00Z"), event("new", "2026-12-10T17:00:00Z")] });
    const r = await run({ at: "2026-12-10T15:00:00Z", chip: "tonight" });
    expect(r.rows.find((x: Row) => x.key === "whats_on")!.cards.map((c: Card) => c.id)).toEqual(["new"]);
  });

  it("marks a row failed when its source fails, and the others still show", async () => {
    feedFor.mockImplementation(async (_d: unknown, _v: unknown, name: string) => {
      if (name === "events_tonight") throw new Error("down");
      return { items: [], advisories: [] };
    });
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    const on = r.rows.find((x: Row) => x.key === "whats_on")!;
    expect(on.failed).toBe(true);
    expect(on.empty).toBeNull();
    expect(r.rows.find((x: Row) => x.key === "trending_near")!.failed).toBe(false);
  });

  it("with no account, reads nothing personal and says to sign in", async () => {
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    expect(r.personal).toBe(false);
    for (const k of ["visited", "want_to_go"]) {
      const row = r.rows.find((x: Row) => x.key === k);
      if (row) expect(row.empty).toMatch(/sign in/i);
    }
    expect(feedFor.mock.calls.every((c) => c[1] === null)).toBe(true);
  });

  it("with location off, the device position is not passed on", async () => {
    switches.mockResolvedValue({ location: false });
    const r = await run({ at: "2026-12-10T15:00:00Z", lat: -1.28, lng: 36.8, pointFrom: "device" }, "u1");
    expect(r.usedPosition).toBe(false);
    for (const c of feedFor.mock.calls) {
      expect(c[3].lat).toBeUndefined();
      expect(c[3].lng).toBeUndefined();
    }
  });
});

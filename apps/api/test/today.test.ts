/** No database. The Today route: row order by clock, empty states, consent, everyday and started cards. */
import { buildTodayStates } from "@tonightly/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";

const feedFor = vi.fn();
const trendingFeed = vi.fn();
const trendState = vi.fn();
const switches = vi.fn();
const asUser = vi.fn();
vi.mock("../src/modules/places/discovery", () => ({ feedFor: (...a: unknown[]) => feedFor(...a) }));
vi.mock("../src/modules/places/trending", () => ({ trendingFeed: (...a: unknown[]) => trendingFeed(...a), trendState: (...a: unknown[]) => trendState(...a) }));
vi.mock("../src/modules/consents/switch", async (orig) => ({
  ...(await orig<typeof import("../src/modules/consents/switch")>()),
  viewerSwitches: (...a: unknown[]) => switches(...a),
}));

const deps = {
  log: { warn: vi.fn() },
  db: { asCaller: async () => [{ id: "city-1" }, { id: "1", ageLimit: 21 }, { id: "2", ageLimit: 18 }], asUser: (...a: unknown[]) => asUser(...a),
    // Said under 18? Nobody here did.
    service: async () => false },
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
  asUser.mockResolvedValue({ granted: true });
  trendingFeed.mockResolvedValue([]);
  trendState.mockResolvedValue({ countedAt: "2026-12-10T14:00:00.000Z", paused: false });
  feeds({});
});

describe("Today cards keep their warnings (U3)", () => {
  it("a trending event says sold out, moved or unconfirmed, its age limit, and when it was checked; a ranked card says its check", async () => {
    const trend = (id: string, status: string, label = "verified") => ({ kind: "event", rank: 1, isNew: true, reasons: [{ signal: "buzz_mention", count: 3 }], place: null,
      event: { id, title: `E ${id}`, category: "music", startsAt: "2026-12-10T20:00:00Z", priceFromMinor: null, status, label, lastChecked: "2026-12-10T09:00:00.000Z" } });
    trendingFeed.mockImplementation(async (_d: unknown, _v: unknown, _c: unknown, kind: string) => (kind === "event" ? [trend("1", "sold_out"), trend("2", "moved", "unconfirmed"), trend("3", "scheduled")] : []));
    feeds({ for_you: [place("p1", { verified_at: "2026-12-01T09:00:00Z" })] });
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    const cards = r.rows.flatMap((x) => x.cards) as unknown as { id: string; flags: string[]; checkedAt: string | null }[];
    const of = (id: string) => cards.find((c) => c.id === id);
    expect(of("1")).toMatchObject({ flags: ["sold_out", "age_limit:21"], checkedAt: "2026-12-10T09:00:00.000Z" });
    expect(of("2")!.flags).toEqual(["moved", "unconfirmed", "adults_only"]);
    expect(of("3")!.flags).toEqual([]);
    expect(of("p1")!.checkedAt).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("GET /today", () => {
  it("at 6pm puts trending near you first, with the chips", async () => {
    const r = await run({ at: "2026-12-10T15:00:00Z" }); // 18:00 Nairobi, Thursday
    expect(r.chip).toBe("tonight");
    expect(r.rows[0]!.key).toBe("trending_near");
    expect(r.chips.map((c: { label: string }) => c.label)).toContain("Late night");
  });

  it("late at night puts open right now first and asks for that feed", async () => {
    const r = await run({ at: "2026-12-10T20:30:00Z" }); // 23:30 Nairobi
    expect(r.chip).toBe("late");
    expect(r.rows[0]!.key).toBe("right_now");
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
    const card = r.rows.find((x: Row) => x.key === "picks")!.cards[0]!;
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

  it("marks Reliable failed when the nearby read fails and fewer than 3 cards are left, and not with 3", async () => {
    const feed = (items: unknown[]) => feedFor.mockImplementation(async (_d: unknown, _v: unknown, name: string) => {
      if (name === "nearby") throw new Error("down");
      return { items: name === "for_you" ? items : [], advisories: [] };
    });
    const reliable = async () => (await run({ at: "2026-12-10T15:00:00Z" })).rows.find((x: Row) => x.key === "reliable")!;
    feed([]);
    expect(await reliable()).toMatchObject({ failed: true, empty: null });
    feed([place("p1"), place("p2")]);
    expect(await reliable()).toMatchObject({ failed: true, empty: null, cards: [] });
    feed([place("p1"), place("p2"), place("p3")]);
    expect((await reliable()).failed).toBe(false);
    expect((await reliable()).cards).toHaveLength(3);
  });

  // pf21-c1 minor 2: a partly failed read must not end in "Not much listed in Karen".
  it("never calls an area quiet after the nearby read failed", async () => {
    feedFor.mockImplementation(async (_d: unknown, _v: unknown, name: string) => {
      if (name === "nearby") throw new Error("down");
      return { items: name === "for_you" ? [place("p1"), place("p2")] : [], advisories: [] };
    });
    const r = await run({ at: "2026-12-10T15:00:00Z", areaId: "area-1" });
    const states = buildTodayStates({ data: r as never, now: new Date("2026-12-10T15:00:00Z"), areaName: "Karen" });
    expect(states.quiet).toBeNull();
    expect(states.errorBanner).toMatch(/didn.t load/);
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

  it("with personalisation off, the person's own rows are not read and personal is false", async () => {
    asUser.mockResolvedValue({ granted: false });
    const r = await run({ at: "2026-12-10T15:00:00Z" }, "u1");
    expect(r.personal).toBe(false);
    expect(asUser).toHaveBeenCalledTimes(1); // only the switch itself; no saves or visits read
    for (const k of ["visited", "want_to_go"]) {
      const row = r.rows.find((x: Row) => x.key === k)!;
      expect(row.cards).toEqual([]);
      expect(row.empty).toMatch(/personalisation/i);
    }
  });

  it("with personalisation on, the person's own rows are read", async () => {
    asUser.mockImplementation(async (_u: string, fn: (tx: unknown) => unknown) => {
      const tx = (strings: TemplateStringsArray) => String(strings[0]).includes("public.consents")
        ? [{ type: "personalisation", granted: true, wordingVersion: "v1", surface: "test", at: new Date() }]
        : [{ id: "00000000-0000-4000-8000-0000000000aa", name: "Saved Bar", category: "bar", area: "Kilimani", price: 150000 }];
      return fn(tx);
    });
    const r = await run({ at: "2026-12-10T15:00:00Z" }, "u1");
    expect(r.personal).toBe(true);
    expect(r.rows.find((x: Row) => x.key === "want_to_go")!.cards.map((c: Card) => c.id)).toEqual(["00000000-0000-4000-8000-0000000000aa"]);
  });

  it("a picked area keeps only trending places in that area, and events the feeds also ranked", async () => {
    const A = "00000000-0000-4000-8000-0000000000a1";
    const tp = (id: string, areaId: string) => ({ kind: "place", isNew: false, reasons: [], place: { id, name: id, category: "bar", pricePerHeadMinor: null, areaId }, event: null });
    trendingFeed.mockImplementation(async (_d: unknown, _v: unknown, _c: string, kind: string) =>
      kind === "place" ? [tp("in", A), tp("out", "other-area")] : []);
    const r = await run({ at: "2026-12-10T15:00:00Z", areaId: A });
    expect(r.rows.find((x: Row) => x.key === "trending_near")!.cards.map((c: Card) => c.id)).toEqual(["in"]);
    expect(feedFor.mock.calls.every((c) => c[3].areaId === A)).toBe(true);
  });
});

describe("GET /today: the trend run (PF21)", () => {
  it("passes on the hour the list was counted", async () => {
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    expect(r.trends).toEqual({ countedAt: "2026-12-10T14:00:00.000Z", paused: false });
  });

  it("switched off: reads no trend list and says so on the trend rows", async () => {
    trendState.mockResolvedValue({ countedAt: null, paused: true });
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    expect(trendingFeed).not.toHaveBeenCalled();
    expect(r.trends).toEqual({ countedAt: null, paused: true });
    for (const row of r.rows.filter((x) => ["trending_near", "social", "new_rising"].includes(x.key))) {
      expect(row).toMatchObject({ cards: [], empty: "Trend counts are switched off for now.", failed: false });
    }
  });

  it("a run that cannot be read leaves the field out and keeps the rows", async () => {
    trendState.mockRejectedValue(new Error("down"));
    const r = await run({ at: "2026-12-10T15:00:00Z" });
    expect("trends" in r).toBe(false);
    expect(r.rows.length).toBeGreaterThan(0);
  });
});

/**
 * One ask and one set of rows through all four paths (plan/19 3b.2, "Done when" 1): the Today and
 * Explore feed (`rankFeed`), Pitch a spot (`pitchIdeasFrom`), Tilly suggest and Tilly pick
 * (`tillyCandidates`, then the suggest agent's `choosePicks`). Each is the pure step its route
 * handler calls after fetching. Same order, apart from the documented surface rules: Pitch a spot
 * shows 10, Tilly suggest 3 with at most 2 from one area, Tilly pick 1.
 */
import { describe, expect, it } from "vitest";
import { choosePicks } from "../src/modules/ask/agents";
import { orderThings, thingEventItem, thingPlaceItem } from "../src/modules/ask/engine";
import { feedOrigin, pitchIdeasFrom, rankFeed, tillyCandidates, type GroupCheck, type RankedRowLike } from "../src/modules/places/picks";

// Friday 11 Dec 2026, 19:00 in Nairobi.
const AT = new Date("2026-12-11T16:00:00Z");
const WINDOW = { start: AT, end: new Date(AT.getTime() + 2 * 3_600_000) };
const AREAS = ["Westlands", "Kilimani", "Karen", "CBD"];

function row(i: number, over: Record<string, unknown> = {}): RankedRowLike & { reason: Record<string, unknown>; mix: Record<string, unknown> } {
  return {
    kind: "place",
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    score: 1 - i / 100,
    parts: { taste: (i % 4) / 4 },
    flags: [],
    reason: {},
    mix: {},
    display: {
      name: `Made-up place ${i}`,
      category: ["food", "family", "culture"][i % 3],
      area: AREAS[i % 4],
      lat: -1.28 + i * 0.003,
      lng: 36.8 - i * 0.002,
      distance_km: (i * 1.7) % 9,
      price_per_head_minor: (800 + ((i * 370) % 2500)) * 100,
      rating: 3.5 + (i % 3) * 0.5,
      take_count: 10 + i * 3,
      open_now: true,
      status: "open",
      ...over,
    },
  };
}

const ROWS = Array.from({ length: 14 }, (_, i) => row(i + 1));
const ok = (r: RankedRowLike): GroupCheck => ({ placeId: r.id, name: String(r.display.name), eligible: true, failures: [], unknowns: [], members: [{ B: 1 }], travel: { longest: 20 } });
const noFlags = () => [] as string[];

function fourPaths(rows: typeof ROWS, options = {}) {
  const feed = rankFeed("right_now", rows, { at: AT }, options).items.map((x) => x.id);
  const pitch = pitchIdeasFrom(rows, { at: AT, window: WINDOW }, [], options).ideas.map((x) => x.id);
  const cands = tillyCandidates(rows, rows.map(ok), { at: AT, window: WINDOW }, noFlags, options);
  const tillyOrder = cands.filter((c) => c.eligible).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).map((c) => c.id);
  const suggest = choosePicks(cands, new Set(), 4).map((p) => p.id);
  const pick = choosePicks(cands, new Set(), 4, 1).map((p) => p.id);
  return { feed, pitch, tillyOrder, suggest, pick, cands };
}

describe("one engine, four paths", () => {
  it("Today/Explore, Pitch a spot, Tilly suggest and Tilly pick give the same order", () => {
    const p = fourPaths(ROWS);
    expect(p.feed).toHaveLength(14);
    // Pitch a spot: the same order, 10 shown.
    expect(p.pitch).toEqual(p.feed.slice(0, 10));
    // Tilly: every candidate in the same order.
    expect(p.tillyOrder).toEqual(p.feed);
    // Tilly suggest: 3, in that order, at most 2 from one area.
    expect(p.suggest).toHaveLength(3);
    const idx = p.suggest.map((id) => p.feed.indexOf(id));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    const areaOf = new Map(ROWS.map((r) => [r.id, r.display.area]));
    const perArea = new Map<unknown, number>();
    for (const id of p.suggest) perArea.set(areaOf.get(id), (perArea.get(areaOf.get(id)) ?? 0) + 1);
    expect(Math.max(...perArea.values())).toBeLessThanOrEqual(2);
    // Tilly pick: the first.
    expect(p.pick).toEqual([p.feed[0]]);
  });

  it("leaves a bar out on every path, until the group's plan asks for it", () => {
    const bar = row(0, { category: "drinks", name: "Made-up bar" });
    const rows = [bar, ...ROWS];
    const p = fourPaths(rows);
    for (const ids of [p.feed, p.pitch, p.tillyOrder, p.suggest, p.pick]) expect(ids).not.toContain(bar.id);
    expect(p.feed).toEqual(fourPaths(ROWS).feed);
    const ask = { at: AT, window: WINDOW, nightlife: true };
    expect(tillyCandidates(rows, rows.map(ok), ask, noFlags).find((c) => c.id === bar.id)?.eligible).toBe(true);
    expect(pitchIdeasFrom([bar, ROWS[0]!], ask, []).ideas.map((x) => x.id)).toContain(bar.id);
  });

  it("the same rows in another order give the same answer on every path", () => {
    const a = fourPaths(ROWS);
    const b = fourPaths([...ROWS].reverse());
    expect(b.feed).toEqual(a.feed);
    expect(b.pitch).toEqual(a.pitch);
    expect(b.suggest).toEqual(a.suggest);
    expect(b.pick).toEqual(a.pick);
  });

  it("an advisory hides the same places on every path", () => {
    const options = { advisories: [{ areas: ["CBD"], date: "2026-12-11", action: "hide" as const, note: "Protests in the CBD today." }] };
    const p = fourPaths(ROWS, options);
    const cbd = new Set(ROWS.filter((r) => r.display.area === "CBD").map((r) => r.id));
    for (const ids of [p.feed, p.pitch, p.suggest, p.pick]) expect(ids.some((id) => cbd.has(id))).toBe(false);
    expect(p.cands.filter((c) => cbd.has(c.id)).every((c) => !c.eligible)).toBe(true);
  });

  it("every card carries the engine's score and reason, and Tilly's line uses the same reason", () => {
    const feed = rankFeed("right_now", ROWS, { at: AT }).items;
    for (const it of feed) {
      expect(it.match?.score).toBeGreaterThanOrEqual(0);
      expect(it.match?.reason.length).toBeGreaterThan(0);
    }
    const cands = tillyCandidates(ROWS, ROWS.map(ok), { at: AT, window: WINDOW }, noFlags);
    const [first] = choosePicks(cands, new Set(), 4, 1);
    const same = cands.find((c) => c.id === first!.id)!;
    expect(first!.reason).toContain(same.reason!.split(" · ")[0]!);
  });

  it("a feed keeps cards that are not places or events in their slots", () => {
    const take = { kind: "take", id: "00000000-0000-4000-8000-0000000000aa", score: 0.9, parts: {}, flags: [], reason: {}, mix: {}, display: {} };
    const items = [ROWS[0]!, take, ...ROWS.slice(1, 4)];
    const out = rankFeed("for_you", items, { at: AT }).items;
    expect(out[1]!.kind).toBe("take");
    expect(out).toHaveLength(5);
  });

  it("For You keeps a Saturday gig on a Wednesday, and a Tuesday hide leaves Monday alone (ps39 fix1)", () => {
    const wed = new Date("2026-12-09T07:00:00Z");
    const gig = { kind: "event", id: "00000000-0000-4000-8000-0000000000ee", score: 0.5, parts: {}, flags: [], display: { title: "Saturday gig", category: "events", area: "Westlands", starts_at: "2026-12-12T16:00:00Z", status: "scheduled" } };
    const items = [ROWS[0]!, gig, ...ROWS.slice(1, 4)];
    expect(rankFeed("for_you", items, { at: wed }).items.map((x) => x.id)).toContain(gig.id);
    expect(rankFeed("nearby", items, { at: wed }).items).toHaveLength(items.length);
    // Monday 14 Dec 10:00: a Tuesday hide on the gig's area does not touch Monday's feed.
    const mon = new Date("2026-12-14T07:00:00Z");
    const adv = [{ areas: ["CBD"], date: "2026-12-15", action: "hide" as const, note: "x" }];
    const monRows = [row(3, { open_now: undefined }), row(7, { open_now: undefined })];
    expect(rankFeed("for_you", monRows, { at: mon }, { advisories: adv }).items).toHaveLength(2);
  });

  it("Pitch a spot: a place the group check finds closed in the Plan's Saturday window is not an idea (ps39 fix1)", () => {
    const sat = { start: new Date("2026-12-12T16:00:00Z"), end: new Date("2026-12-12T19:00:00Z") };
    const at = new Date("2026-12-09T07:00:00Z");
    const closed = row(1, { open_now: false });
    const unknown = row(2, { open_now: undefined });
    const open = row(3);
    const checks: GroupCheck[] = [
      { ...ok(closed), failures: [{ kind: "hours", publicText: "closed then" }] },
      { ...ok(unknown), unknowns: [{ kind: "hours", publicText: "hours not confirmed" }] },
      ok(open),
    ];
    const r = pitchIdeasFrom([closed, unknown, open], { at, window: sat }, [], {}, checks);
    expect(r.ideas.map((i) => i.id).sort()).toEqual([unknown.id, open.id].sort());
    expect(r.ideas.find((i) => i.id === unknown.id)!.flags).toContain("hours not confirmed");
  });

  it("Pitch a spot: the age limit reads as the plain label", () => {
    const adult = { ...row(1), flags: ["adults_only"] };
    const older = { ...row(2), flags: ["age_limit:21"] };
    const { ideas } = pitchIdeasFrom([adult, older], { at: AT, window: WINDOW }, []);
    expect(Object.fromEntries(ideas.map((i) => [i.id, i.flags.filter((x) => x !== "hours not confirmed")]))).toEqual({ [adult.id]: ["18+, bring ID"], [older.id]: ["21+, bring ID"] });
  });

  it("other feeds keep the SQL's order and gain nothing", () => {
    const out = rankFeed("friends", ROWS, { at: AT }).items;
    expect(out.map((x) => x.id)).toEqual(ROWS.map((x) => x.id));
    expect(out.every((x) => !("match" in x))).toBe(true);
  });

  it("a place the group check finds closed for the window is never Tilly's pick", () => {
    const checks = ROWS.map(ok);
    const best = fourPaths(ROWS).pick[0]!;
    const closed = checks.map((c) => (c.placeId === best ? { ...c, failures: [{ kind: "hours", publicText: "closed then" }] } : c));
    const cands = tillyCandidates(ROWS, closed, { at: AT, window: WINDOW }, noFlags);
    expect(choosePicks(cands, new Set(), 4, 1).map((p) => p.id)).not.toContain(best);
  });
});

describe("Tilly's chat finder orders through the engine (ps39 fix1)", () => {
  const place = (id: string, area: string) => thingPlaceItem({ id, name: id, category: "food", tags: [], area, avgSpendKes: 1000, hours: [{}], rating: 4 }, true);
  const gig = (id: string, start: string, end: string) => thingEventItem({ id, title: id, category: "events", tags: [], area: "Westlands", start, end, status: "scheduled" });

  it("drops a started event, keeps a coming one, and puts events first tonight", () => {
    const r = orderThings({ surface: "explore", at: AT, window: { start: AT, end: new Date(AT.getTime() + 6 * 3_600_000) } }, [place("p1", "Westlands"), gig("started", "2026-12-11T15:00:00Z", "2026-12-11T20:00:00Z"), gig("coming", "2026-12-11T17:30:00Z", "2026-12-11T20:00:00Z")], {}, { eventsFirst: true });
    expect(r.picks.map((p) => p.id)).toEqual(["coming", "p1"]);
    expect(r.leftOut).toEqual({ started: 1 });
  });

  it("hides an advised area and shows the note", () => {
    const adv = [{ areas: ["CBD"], date: "2026-12-11", action: "hide" as const, note: "Protests in the CBD." }];
    const r = orderThings({ surface: "explore", at: AT, window: { start: AT, end: new Date(AT.getTime() + 2 * 3_600_000) } }, [place("a", "CBD"), place("b", "Westlands")], { advisories: adv });
    expect(r.picks.map((p) => p.id)).toEqual(["b"]);
    expect(r.leftOut).toEqual({ advisory: 1 });
  });
});

describe("the match on a feed card (T23)", () => {
  it("is the same for a place on Today (for_you) and on Explore (nearby) for the same ask", () => {
    const of = (feed: string) => new Map(rankFeed(feed, ROWS, { at: AT }).items.map((x) => [x.id, x.match]));
    const today = of("for_you");
    const explore = of("nearby");
    expect(today.size).toBeGreaterThan(0);
    for (const [id, match] of today) expect(explore.get(id)).toEqual(match);
  });

  it("calls a card near you only from the person's own position, never from a picked area or pin", () => {
    const here = { lat: Number(ROWS[0]!.display.lat), lng: Number(ROWS[0]!.display.lng) };
    const reason = (pointFrom?: string) => rankFeed("nearby", [ROWS[0]!], { at: AT, origin: feedOrigin(here, pointFrom) }).items[0]!.match!.reason;
    expect(reason("device")).toContain("near you");
    expect(reason(undefined)).toContain("near you");
    expect(feedOrigin({}, "device")).toBeUndefined();
    // The row's distance_km is from the picked point, not the person: no distance is stated.
    const far = row(1, { distance_km: 0.8 });
    for (const pointFrom of ["area", "map_pick"]) {
      expect(feedOrigin(here, pointFrom)).toBeUndefined();
      const said = rankFeed("nearby", [far], { at: AT, origin: feedOrigin(here, pointFrom) }).items[0]!.match!.reason;
      expect(said).not.toContain("near you");
      expect(said).not.toContain("km away");
    }
  });

  it("keeps the same order and scores with no origin, because rows carry their own distance", () => {
    const ranked = (origin: ReturnType<typeof feedOrigin>) => rankFeed("nearby", ROWS, { at: AT, origin }).items.map((x) => [x.id, x.match!.score]);
    expect(ranked(undefined)).toEqual(ranked(feedOrigin({ lat: -1.28, lng: 36.8 }, "device")));
  });

  it("says open now on Right now only for a place whose status is open", () => {
    const said = (over: Record<string, unknown>) => rankFeed("right_now", [row(1, over)], { at: AT }).items[0]?.match?.reason;
    expect(said({ status: "open" })).toContain("open now");
    expect(said({ status: "unverified" })).toBeDefined();
    expect(said({ status: "unverified" })).not.toContain("open");
    expect(said({ status: undefined })).not.toContain("open");
    expect(said({ status: "unverified", open_now: false })).toBeUndefined();
  });
});

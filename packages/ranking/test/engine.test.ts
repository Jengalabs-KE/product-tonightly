import { describe, expect, it } from "vitest";
import { GOING_OUT, SURFACES, suggest, trendingOf, trendRow, type EngineAsk, type EngineItem, type WeeklyHours } from "../src/index.js";

// Friday 11 Dec 2026, 19:00 in Nairobi (16:00 UTC).
const AT = new Date("2026-12-11T16:00:00Z");
const EVERY_DAY = (from: string, to: string): WeeklyHours => ({ 0: [[from, to]], 1: [[from, to]], 2: [[from, to]], 3: [[from, to]], 4: [[from, to]], 5: [[from, to]], 6: [[from, to]] });
const LATE = EVERY_DAY("12:00", "02:00");

function place(id: string, over: Partial<EngineItem> = {}): EngineItem {
  return { id, kind: "place", name: `Place ${id}`, category: "food", area: "Westlands", lat: -1.2676, lng: 36.8108, hours: LATE, pricePerHead: 1500, ...over };
}

const ask = (over: Partial<EngineAsk> = {}): EngineAsk => ({ surface: "explore", at: AT, ...over });

describe("hard rules: never picked, one case each", () => {
  it("drops a pick over the budget, even with the best score", () => {
    const r = suggest(ask({ budgetMax: 1000 }), [place("a", { pricePerHead: 5000, friendsSaved: 9 }), place("b", { pricePerHead: 800 })]);
    expect(r.picks.map((p) => p.id)).toEqual(["b"]);
    expect(r.leftOut).toEqual({ budget: 1 });
  });

  it("drops a place closed at the asked time", () => {
    const r = suggest(ask(), [place("a", { hours: EVERY_DAY("08:00", "17:00") }), place("b")]);
    expect(r.picks.map((p) => p.id)).toEqual(["b"]);
    expect(r.leftOut).toEqual({ hours: 1 });
  });

  it("drops a place the caller knows is closed then, even with no weekly hours", () => {
    const r = suggest(ask(), [place("a", { hours: null, openAtAsk: false })]);
    expect(r.picks).toEqual([]);
  });

  it("checks hours at the asked window, not at the moment of asking", () => {
    // Asked at 19:00 for tomorrow 10:00 to 13:00: a brunch place open 08:00 to 15:00 fits, a bar opening at 17:00 does not.
    const window = { start: new Date("2026-12-12T07:00:00Z"), end: new Date("2026-12-12T10:00:00Z") };
    const r = suggest(ask({ window }), [place("brunch", { hours: EVERY_DAY("08:00", "15:00") }), place("bar", { hours: EVERY_DAY("17:00", "02:00") })]);
    expect(r.picks.map((p) => p.id)).toEqual(["brunch"]);
  });

  it("knows a span past midnight: open at 01:00 on a 12:00 to 02:00 day", () => {
    const at = new Date("2026-12-11T22:00:00Z"); // 01:00 Saturday in Nairobi
    const r = suggest(ask({ at }), [place("a")]);
    expect(r.picks.map((p) => p.id)).toEqual(["a"]);
  });

  it("drops what is not a going-out place unless asked for by category", () => {
    const items = [place("bank", { category: "other" }), place("cafe")];
    expect(suggest(ask(), items).picks.map((p) => p.id)).toEqual(["cafe"]);
    expect(suggest(ask(), items).leftOut).toEqual({ not_going_out: 1 });
    expect(suggest(ask({ categories: ["other"] }), items).picks.map((p) => p.id)).toEqual(["bank"]);
  });

  it("counts all 10 categories as going out, stays and business included", () => {
    expect(GOING_OUT).toHaveLength(10);
    const r = suggest(ask({ nightlife: true }), GOING_OUT.map((c) => place(c, { category: c })));
    expect(r.picks.map((p) => p.id).sort()).toEqual([...GOING_OUT].sort());
    expect(r.leftOut).toEqual({});
  });

  it("leaves bars and clubs out until the ask names them", () => {
    const items = [
      ...GOING_OUT.map((c) => place(c, { category: c })),
      place("hotel-bar", { category: "hospitality", tags: ["Wine bar"] }),
      { id: "gig", kind: "event", name: "gig", category: "nightlife", tags: ["live-music"], area: "Westlands", startsAt: "2026-12-11T18:00:00Z" } as EngineItem,
      { id: "club-night", kind: "event", name: "club night", category: "nightlife", tags: ["nightlife-parties"], area: "Westlands", startsAt: "2026-12-11T18:00:00Z" } as EngineItem,
    ];
    const window = { start: AT, end: new Date("2026-12-11T20:00:00Z") };
    const plain = suggest(ask({ window, limit: 40 }), items);
    const ids = plain.picks.map((p) => p.id);
    for (const id of ["drinks", "nightlife", "hotel-bar", "club-night"]) expect(ids).not.toContain(id);
    expect(ids).toEqual(expect.arrayContaining(["food", "family", "culture", "gig"]));
    expect(plain.leftOut).toEqual({ nightlife: 4 });
    // Asked for by kind, the bar is the answer.
    expect(suggest(ask({ categories: ["drinks"], limit: 40 }), items).picks.map((p) => p.id)).toContain("drinks");
    // Asked for by the group's plan, nothing is left out.
    expect(suggest(ask({ window, nightlife: true, limit: 40 }), items).leftOut).toEqual({});
  });

  it("drops an event that has already started (T25), and one outside the window", () => {
    const ev = (id: string, startsAt: string): EngineItem => ({ id, kind: "event", name: id, category: "events", area: "Westlands", startsAt });
    const r = suggest(ask({ window: { start: AT, end: new Date("2026-12-12T02:00:00Z") } }), [
      ev("started", "2026-12-11T15:30:00Z"),
      ev("later", "2026-12-11T18:00:00Z"),
      ev("tomorrow", "2026-12-12T17:00:00Z"),
    ]);
    expect(r.picks.map((p) => p.id)).toEqual(["later"]);
    expect(r.leftOut).toEqual({ hours: 1, started: 1 });
  });

  it("drops an event that is on now on every surface, lists included (ps25)", () => {
    const live: EngineItem = { id: "live", kind: "event", name: "live", category: "events", startsAt: "2026-12-11T15:50:00Z", endsAt: "2026-12-11T20:00:00Z" };
    for (const surface of ["today", "explore", "pitch", "tilly_suggest", "tilly_pick"] as const) {
      expect(suggest(ask({ surface }), [live]).picks).toEqual([]);
    }
  });

  it("drops a diet the place says it does not serve, and an allergen it cannot keep out", () => {
    const items = [
      place("veg", { dietsYes: ["vegetarian", "vegan"] }),
      place("grill", { dietsYes: [] }),
      place("nuts", { dietsYes: ["vegan"], allergenUnsafe: ["peanut"] }),
    ];
    const r = suggest(ask({ diets: ["vegan"], allergies: ["peanut"] }), items);
    expect(r.picks.map((p) => p.id)).toEqual(["veg"]);
    expect(r.leftOut).toEqual({ allergy: 1, diet: 1 });
    expect(r.picks[0]!.flags).toContain("unconfirmed:allergy:peanut");
  });

  it("drops limits the database found, age, alcohol-only for non-drinkers, and too small for the group", () => {
    const r = suggest(ask({ minAge: 16, noAlcohol: true, groupSize: 12 }), [
      place("db", { limitsHit: ["faith"] }),
      place("club", { ageLimit: 18 }),
      place("pub", { alcoholOnly: true }),
      place("tiny", { capacity: 6 }),
      place("ok", { capacity: 40 }),
    ]);
    expect(r.picks.map((p) => p.id)).toEqual(["ok"]);
    expect(r.leftOut).toEqual({ age: 1, alcohol: 1, capacity: 1, faith: 1 });
  });

  it("never lets a high score buy back a hard limit (every surface)", () => {
    for (const surface of SURFACES) {
      const r = suggest(ask({ surface, budgetMax: 1000 }), [place("rich", { pricePerHead: 4000, friendsSaved: 20, rating: 5, ratingCount: 200, tags: ["rooftop"] })]);
      expect(r.picks).toEqual([]);
    }
  });

  it("Tilly never picks a paid placement; Explore may show it", () => {
    const items = [place("promo", { promoted: true, friendsSaved: 5 }), place("plain")];
    expect(suggest(ask({ surface: "tilly_suggest" }), items).picks.map((p) => p.id)).toEqual(["plain"]);
    expect(suggest(ask({ surface: "explore" }), items).picks.map((p) => p.id)).toEqual(["promo", "plain"]);
  });
});

/** A check by a person or the venue, inside the 7 days before every ask in this file. */
const JUST_CHECKED = "2026-12-10T09:00:00Z";

describe("reasons state only facts we hold", () => {
  it("a place with unknown hours and no friends: no 'open', no friends, and a flag", () => {
    const r = suggest(ask(), [place("a", { hours: null, friendsSaved: 0, tags: [] })]);
    const p = r.picks[0]!;
    expect(p.reason).not.toMatch(/open|friend|trending/i);
    expect(p.reason).toBe("Westlands · about KSh 1,500 a head");
    expect(p.flags).toContain("hours_unknown");
    expect(p.signals.open).toBeNull();
  });

  it("says friends, near you and open now when those are facts", () => {
    const r = suggest(ask({ origin: { lat: -1.2676, lng: 36.8108, kind: "device" } }), [place("a", { friendsSaved: 4, verifiedAt: JUST_CHECKED })]);
    expect(r.picks[0]!.reason).toBe("4 friends saved it · near you · open now · about KSh 1,500 a head");
  });

  it("says the asked area and the matched tags, and a later time as 'open at'", () => {
    const window = { start: new Date("2026-12-11T17:00:00Z"), end: new Date("2026-12-11T21:00:00Z") };
    const r = suggest(ask({ areas: ["Westlands"], tags: ["rooftop"], window }), [place("a", { tags: ["rooftop", "cocktails"], pricePerHead: undefined, verifiedAt: JUST_CHECKED })]);
    expect(r.picks[0]!.reason).toBe("in Westlands · open at 20:00 · rooftop");
  });

  it("says 'usually open' when nobody has checked the place in 7 days, or ever (U5)", () => {
    const why = (verifiedAt: string | null | undefined) => suggest(ask(), [place("a", { friendsSaved: 0, verifiedAt })]).picks[0]!.reason;
    expect(why(JUST_CHECKED)).toMatch(/· open now/);
    for (const old of [null, undefined, "2026-11-20T09:00:00Z"]) expect(why(old)).toMatch(/· usually open now/);
  });

  it("a place that opens later in the window says when it opens, never the window's start", () => {
    const window = { start: new Date("2026-12-12T03:00:00Z"), end: new Date("2026-12-12T14:00:00Z") }; // Sat 06:00 to 17:00
    const r = suggest(ask({ window }), [place("a", { hours: EVERY_DAY("10:00", "22:00"), pricePerHead: undefined, verifiedAt: JUST_CHECKED })]);
    expect(r.picks[0]!.reason).toBe("Westlands · open from 10:00");
  });

  it("every pick has a score between 0 and 1 and the six signals", () => {
    const r = suggest(ask(), [place("a"), place("b", { friendsSaved: 2 })]);
    for (const p of r.picks) {
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(1);
      expect(Object.keys(p.signals).sort()).toEqual(["budget", "distance", "distanceKm", "fit", "friends", "open", "quality", "taste", "trending"]);
    }
  });
});

describe("trending (T22)", () => {
  const flat = { saves: 100, pitches: 40, takes: 30 };
  it("a big venue with flat activity is not trending", () => {
    expect(trendingOf({ recent: flat, baseline: flat }).trending).toBe(false);
  });
  it("a rise above its own level and the floor is", () => {
    const t = trendingOf({ recent: { saves: 8, pitches: 3, takes: 2 }, baseline: { saves: 2, pitches: 0, takes: 1 }, categoryBaseline: { saves: 3, pitches: 1, takes: 1 } });
    expect(t.trending).toBe(true);
    expect(t.score).toBeGreaterThan(0);
  });
  it("a rise below the floor is not", () => {
    expect(trendingOf({ recent: { saves: 3, pitches: 0, takes: 0 }, baseline: { saves: 0, pitches: 0, takes: 0 } }).trending).toBe(false);
  });
  it("a rise that stays under its category's normal week is not", () => {
    const t = trendingOf({ recent: { saves: 7, pitches: 0, takes: 0 }, baseline: { saves: 1, pitches: 0, takes: 0 }, categoryBaseline: { saves: 30, pitches: 5, takes: 5 } });
    expect(t.trending).toBe(false);
  });
  it("the busy venue scores no trending lift in the engine; the risen one does, and says so", () => {
    const r = suggest(ask(), [
      place("big", { activity: { recent: flat, baseline: flat } }),
      place("risen", { activity: { recent: { saves: 10, pitches: 2, takes: 2 }, baseline: { saves: 2, pitches: 0, takes: 0 } } }),
    ]);
    const big = r.picks.find((p) => p.id === "big")!;
    const risen = r.picks.find((p) => p.id === "risen")!;
    expect(big.signals.trending).toBe(0);
    expect(risen.signals.trending).toBeGreaterThan(0);
    expect(risen.reason).toContain("trending this week");
    expect(big.reason).not.toContain("trending");
  });
  it("three rows: trending, new and rising, reliable", () => {
    expect(trendRow(place("t", { activity: { recent: { saves: 10, pitches: 2, takes: 2 }, baseline: { saves: 2, pitches: 0, takes: 0 } } }))).toBe("trending");
    expect(trendRow(place("n", { listedWeeks: 3, activity: { recent: { saves: 4, pitches: 0, takes: 0 }, baseline: { saves: 3, pitches: 0, takes: 0 } } }))).toBe("new_and_rising");
    expect(trendRow(place("r", { rating: 4.5, ratingCount: 60, activity: { recent: flat, baseline: flat } }))).toBe("reliable");
    expect(trendRow(place("x"))).toBeNull();
  });
});

describe("advisories (T30)", () => {
  const items = [place("cbd", { area: "CBD" }), place("west", { area: "Westlands" })];
  it("hide: the area's places are left out, and the note is given", () => {
    const r = suggest(ask(), items, { advisories: [{ areas: ["CBD"], date: "2026-12-11", action: "hide", note: "Protests expected in the CBD today." }] });
    expect(r.picks.map((p) => p.id)).toEqual(["west"]);
    expect(r.leftOut).toEqual({ advisory: 1 });
    expect(r.advisories).toEqual(["Protests expected in the CBD today."]);
  });
  it("warn: kept, flagged and warned", () => {
    const r = suggest(ask(), items, { advisories: [{ areas: ["CBD"], date: "2026-12-11", action: "warn", note: "Road closures in the CBD." }] });
    const cbd = r.picks.find((p) => p.id === "cbd")!;
    expect(cbd.flags).toContain("advisory:cbd");
    expect(cbd.warnings).toEqual(["Road closures in the CBD."]);
  });
  it("another date: no effect", () => {
    const r = suggest(ask(), items, { advisories: [{ areas: ["CBD"], date: "2026-12-12", action: "hide", note: "x" }] });
    expect(r.picks).toHaveLength(2);
    expect(r.advisories).toEqual([]);
  });
});

describe("advisory dates across midnight (ps39 fix1)", () => {
  const items = [place("cbd", { area: "CBD" }), place("west", { area: "Westlands" })];
  // Tuesday 15 Dec 2026 is the advisory date.
  const tue = [{ areas: ["CBD"], date: "2026-12-15", action: "hide" as const, note: "Protests in the CBD." }];
  const feed = (at: string, end: string) => ask({ surface: "today", at: new Date(at), window: { start: new Date(at), end: new Date(end) } });
  it("Monday 10:00 to 05:00 Tuesday: a Tuesday hide changes nothing", () => {
    const r = suggest(feed("2026-12-14T07:00:00Z", "2026-12-15T02:00:00Z"), items, { advisories: tue });
    expect(r.picks).toHaveLength(2);
    expect(r.advisories).toEqual([]);
  });
  it("Tuesday 10:00 to 05:00 Wednesday: hidden", () => {
    const r = suggest(feed("2026-12-15T07:00:00Z", "2026-12-16T02:00:00Z"), items, { advisories: tue });
    expect(r.picks.map((p) => p.id)).toEqual(["west"]);
  });
  it("Tuesday's night past midnight (Wednesday 01:00) is still Tuesday", () => {
    const r = suggest(feed("2026-12-15T21:30:00Z", "2026-12-16T00:30:00Z"), items, { advisories: tue });
    expect(r.picks.map((p) => p.id)).toEqual(["west"]);
  });
  it("Monday's night past midnight (Tuesday 01:00) is still Monday", () => {
    const r = suggest(feed("2026-12-14T22:00:00Z", "2026-12-15T00:00:00Z"), items, { advisories: tue });
    expect(r.picks).toHaveLength(2);
  });
  it("an event is matched on the date it starts, not the window's", () => {
    const gig = { id: "gig", kind: "event" as const, name: "Gig", category: "events", area: "CBD", startsAt: "2026-12-15T16:00:00Z" };
    const w = feed("2026-12-14T07:00:00Z", "2026-12-15T02:00:00Z");
    const r = suggest({ ...w, eventsUntil: new Date("2026-12-21T07:00:00Z") }, [gig], { advisories: tue });
    expect(r.picks).toEqual([]);
    expect(r.leftOut).toEqual({ advisory: 1 });
  });
});

describe("events later in the week (ps39 fix1)", () => {
  it("a Saturday gig is kept on a Wednesday feed with eventsUntil, and dropped without it", () => {
    const wed = new Date("2026-12-09T07:00:00Z");
    const w = { start: wed, end: new Date("2026-12-09T22:00:00Z") };
    const gig = { id: "gig", kind: "event" as const, name: "Gig", category: "events", area: "Westlands", startsAt: "2026-12-12T16:00:00Z" };
    const base = ask({ surface: "today", at: wed, window: w });
    expect(suggest(base, [gig]).leftOut).toEqual({ hours: 1 });
    const r = suggest({ ...base, eventsUntil: new Date("2026-12-16T07:00:00Z") }, [gig, place("bar")]);
    expect(r.picks.map((p) => p.id).sort()).toEqual(["bar", "gig"]);
  });
});

describe("order", () => {
  const items = Array.from({ length: 12 }, (_, i) => place(`p${String(i).padStart(2, "0")}`, {
    area: ["Westlands", "Kilimani", "Karen"][i % 3], friendsSaved: i % 4, pricePerHead: 500 + i * 300, rating: 3 + (i % 3) * 0.6, ratingCount: 10 + i,
  }));
  it("the same ask and items in any order give the same picks", () => {
    const a = suggest(ask(), items).picks.map((p) => p.id);
    const b = suggest(ask(), [...items].reverse()).picks.map((p) => p.id);
    expect(b).toEqual(a);
  });
  it("every surface shares one order; only the documented surface rules differ", () => {
    const base = suggest(ask({ surface: "explore", limit: 40 }), items).picks.map((p) => p.id);
    expect(suggest(ask({ surface: "today", limit: 40 }), items).picks.map((p) => p.id)).toEqual(base);
    expect(suggest(ask({ surface: "pitch", limit: 40 }), items).picks.map((p) => p.id)).toEqual(base);
    expect(suggest(ask({ surface: "tilly_pick" }), items).picks.map((p) => p.id)).toEqual(base.slice(0, 1));
    // Tilly suggest: 3 picks, at most 2 from one area, otherwise in the shared order.
    const tilly = suggest(ask({ surface: "tilly_suggest" }), items).picks;
    expect(tilly).toHaveLength(3);
    const idx = tilly.map((p) => base.indexOf(p.id));
    expect([...idx].sort((x, y) => x - y)).toEqual(idx);
  });
  it("an asked area comes first; too few there widens to neighbours (never the whole city) and says so", () => {
    const r = suggest(ask({ areas: ["Karen"] }), [place("k", { area: "Karen" }), place("l", { area: "Langata" }), place("w", { area: "Westlands" })], { neighbours: { Karen: ["Langata"] } });
    expect(r.picks.map((p) => p.id)).toEqual(["k", "l"]);
    expect(r.widened).toBe(true);
    expect(r.leftOut).toEqual({ area: 1 });
  });
  it("an area with nothing at all, nor its neighbours, falls back to the city", () => {
    const r = suggest(ask({ areas: ["Gigiri"] }), [place("w", { area: "Westlands" })]);
    expect(r.picks.map((p) => p.id)).toEqual(["w"]);
    expect(r.widened).toBe(true);
  });
  it("asked words: only matches when anything matches; the closest things when nothing does", () => {
    const items = [place("sushi", { tags: ["sushi"] }), place("pizza", { tags: ["pizza"], friendsSaved: 9 })];
    expect(suggest(ask({ tags: ["sushi"] }), items).picks.map((p) => p.id)).toEqual(["sushi"]);
    expect(suggest(ask({ tags: ["sushi"] }), items).leftOut).toEqual({ no_match: 1 });
    expect(suggest(ask({ tags: ["ramen"] }), items).picks.map((p) => p.id)).toEqual(["pizza", "sushi"]);
  });
  it("pitch leaves out what is already pitched", () => {
    const r = suggest(ask({ surface: "pitch", exclude: ["a"] }), [place("a"), place("b")]);
    expect(r.picks.map((p) => p.id)).toEqual(["b"]);
    expect(r.leftOut).toEqual({ already_pitched: 1 });
  });
});

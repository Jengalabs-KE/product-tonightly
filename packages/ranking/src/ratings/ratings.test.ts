import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildWorld } from "@tonightly/fixtures";
import {
  PLANSY_SOURCE,
  RATINGS_TITLE,
  cardRatingLine,
  checkedText,
  compactCount,
  pickOutside,
  ratingsBlockState,
  ratingsBySource,
  round1,
  safeHref,
  type OutsideRatingInput,
  type TakesRatingsInput,
} from "./index.js";
import { parseOutsideRatings, readOutsideRatings } from "./read.js";

// Made-up places only. The "outside" rows mirror private.place_vendor_ratings items.
const place = { name: "Test Grill", area: "Westlands", city: "Nairobi" };
const rated = (rating: number, count: number, verifiedShare = 0.5): TakesRatingsInput => ({
  tonightly: { state: "rated", rating, count, verifiedShare },
  friends: null,
});
const google = (rating: number | string, count: number | null = 1210, extra: Partial<OutsideRatingInput> = {}): OutsideRatingInput => ({
  source: "fixture-vendor",
  label: "Google",
  via: "third-party data",
  rating,
  count,
  checkedOn: "2026-11-12",
  moreUrl: "https://www.google.com/maps/place/?q=place_id:fxv-00001",
  ...extra,
});

describe("each rating shows its source label", () => {
  it("friends, Plansy Takes and Google rows each carry their own label, in that order", () => {
    const v = ratingsBySource({
      place,
      takes: { ...rated(4.2, 38, 0.62), friends: { rating: 4.5, count: 2 } },
      outside: [google(4.35)],
    });
    expect(v.title).toBe(RATINGS_TITLE);
    expect(v.rows.map((r) => r.source)).toEqual(["Friends", PLANSY_SOURCE, "Google"]);
    for (const r of v.rows) {
      expect(r.source.length).toBeGreaterThan(0);
      expect(r.spoken.startsWith(`${r.source}:`)).toBe(true);
    }
    expect(v.rows[1]).toMatchObject({ valueText: "4.2", countText: "38 Takes", detail: "62% backed by a visit" });
    expect(v.rows[2]).toMatchObject({ valueText: "4.4", countText: "1,210 ratings", detail: "via third-party data, checked 12 Nov" });
    expect(v.rows[0]).toMatchObject({ valueText: "4.5", countText: "2 friends" });
  });

  it("New on Plansy: no number under 5 Takes, still labelled", () => {
    const v = ratingsBySource({ place, takes: { tonightly: { state: "new", rating: null, count: 3, verifiedShare: 0 }, friends: null } });
    expect(v.rows).toHaveLength(1);
    expect(v.rows[0]).toMatchObject({ source: PLANSY_SOURCE, value: null, countText: "3 Takes", detail: "New on Plansy" });
    expect(v.empty).toBe(false);
  });

  it("the card line names its source", () => {
    expect(cardRatingLine({ takes: rated(4.24, 38), outside: [google(4.6)] })).toMatchObject({ text: "★ 4.2 Plansy (38)", source: "Plansy" });
    expect(cardRatingLine({ takes: { tonightly: { state: "new", rating: null, count: 2, verifiedShare: 0 }, friends: null }, outside: [google(4.6, 1210)] }))
      .toMatchObject({ text: "★ 4.6 Google (1.2k)", source: "Google" });
    expect(cardRatingLine({ takes: { tonightly: { state: "new", rating: null, count: 2, verifiedShare: 0 }, friends: null }, outside: [] }))
      .toMatchObject({ text: "New on Plansy", source: "Plansy", value: null });
    expect(cardRatingLine({ takes: null, outside: [] })).toBeNull();
  });
});

describe("ratings are never averaged together", () => {
  it("a Plansy 3.0 and a Google 5.0 stay 3.0 and 5.0: no 4.0 anywhere", () => {
    const v = ratingsBySource({ place, takes: { ...rated(3, 10), friends: { rating: 2, count: 1 } }, outside: [google(5)] });
    const values = v.rows.map((r) => r.value);
    expect(values).toEqual([2, 3, 5]);
    const text = JSON.stringify(v);
    expect(text).not.toMatch(/"4\.0"|"3\.3"|"3\.5"/);
    expect(Object.keys(v).sort()).toEqual(["empty", "links", "note", "rows", "title"]);
    expect(v.note).toMatch(/never mix/);
  });

  it("property: every row's number is its own source's number, rounded to one place, whatever the mix", () => {
    const rating = fc.double({ min: 0, max: 5, noNaN: true });
    fc.assert(
      fc.property(rating, fc.integer({ min: 5, max: 5000 }), rating, fc.integer({ min: 1, max: 50 }), rating, (p, n, g, fn, f) => {
        const v = ratingsBySource({ place, takes: { ...rated(p, n), friends: { rating: f, count: fn } }, outside: [google(g)] });
        const byKind = Object.fromEntries(v.rows.map((r) => [r.kind, r.value]));
        expect(byKind.friends).toBe(round1(f));
        expect(byKind.plansy).toBe(round1(p));
        expect(byKind.outside).toBe(round1(g));
        expect(v.rows).toHaveLength(3);
        const card = cardRatingLine({ takes: rated(p, n), outside: [google(g)] });
        expect(card?.value).toBe(round1(p));
      }),
      { numRuns: 300 },
    );
  });

  it("shows at most one outside rating, the chosen source first, else the newest", () => {
    const a = google(4.1, 10, { source: "fixture-vendor", checkedOn: "2026-11-01" });
    const b = google(3.9, 20, { source: "google_places", checkedOn: "2026-11-20" });
    expect(ratingsBySource({ place, takes: rated(4, 9), outside: [a, b] }).rows.filter((r) => r.kind === "outside")).toHaveLength(1);
    expect(pickOutside([a, b])?.source).toBe("google_places");
    expect(pickOutside([a, b], "fixture-vendor")?.source).toBe("fixture-vendor");
    expect(pickOutside([a, b], "missing")?.source).toBe("google_places");
  });
});

describe("link-outs", () => {
  it("the outside row links to its own page", () => {
    const v = ratingsBySource({ place, takes: rated(4, 9), outside: [google(4.4)] });
    expect(v.rows[1]!.link).toEqual({ text: "See on Google", source: "Google", href: "https://www.google.com/maps/place/?q=place_id:fxv-00001" });
    expect(v.links).toEqual([]);
  });

  it("no outside rating (vendor off): Takes plus See on Google Maps and See on TripAdvisor", () => {
    const v = ratingsBySource({ place, takes: rated(4, 9), outside: [] });
    expect(v.rows.map((r) => r.kind)).toEqual(["plansy"]);
    expect(v.links.map((l) => l.text)).toEqual(["See on Google Maps", "See on TripAdvisor"]);
    expect(v.links[0]!.href).toBe("https://www.google.com/maps/search/?api=1&query=Test%20Grill%2C%20Westlands%2C%20Nairobi");
    expect(v.links[1]!.href).toBe("https://www.tripadvisor.com/Search?q=Test%20Grill%2C%20Westlands%2C%20Nairobi");
  });

  it("a non-https or broken source link is dropped; Google falls back to a Maps search", () => {
    for (const bad of ["javascript:alert(1)", "http://example.test/x", "not a url", null]) {
      const v = ratingsBySource({ place, takes: rated(4, 9), outside: [google(4.4, 5, { moreUrl: bad })] });
      expect(v.rows[1]!.link?.href.startsWith("https://www.google.com/maps/search/")).toBe(true);
    }
    const other = ratingsBySource({ place, takes: rated(4, 9), outside: [google(4.4, 5, { label: "Other", moreUrl: "javascript:x" })] });
    expect(other.rows[1]!.link).toBeNull();
    expect(safeHref("https://a.test/b")).toBe("https://a.test/b");
    expect(safeHref("ftp://a.test")).toBeNull();
  });
});

describe("states and edge cases", () => {
  it("empty: no friends, no Takes, no outside rating", () => {
    const v = ratingsBySource({ place, takes: { tonightly: { state: "new", rating: null, count: 0, verifiedShare: 0 }, friends: null }, outside: [] });
    expect(v.empty).toBe(true);
    expect(v.rows[0]).toMatchObject({ countText: "No Takes yet", detail: "Be the first to post a Take" });
    expect(ratingsBlockState({ loading: false, error: false, view: v })).toBe("empty");
  });

  it("loading, error and ready", () => {
    const v = ratingsBySource({ place, takes: rated(4, 9) });
    expect(ratingsBlockState({ loading: true, error: false, view: null })).toBe("loading");
    expect(ratingsBlockState({ loading: false, error: true, view: null })).toBe("error");
    expect(ratingsBlockState({ loading: false, error: false, view: null })).toBe("error");
    expect(ratingsBlockState({ loading: false, error: false, view: v })).toBe("ready");
  });

  it("an outside rating alone is not empty", () => {
    const v = ratingsBySource({ place, takes: { tonightly: { state: "new", rating: null, count: 0, verifiedShare: 0 }, friends: null }, outside: [google("4.40")] });
    expect(v.empty).toBe(false);
    expect(v.rows[1]).toMatchObject({ source: "Google", value: 4.4 });
  });

  it("bad numbers are not shown: out of range, NaN, a friends row with no friends", () => {
    const v = ratingsBySource({ place, takes: { ...rated(7, 9), friends: { rating: 4, count: 0 } }, outside: [google(9), google("x")] });
    expect(v.rows.map((r) => [r.kind, r.value])).toEqual([["plansy", null]]);
  });

  it("formats counts and dates", () => {
    expect([950, 1210, 9999, 12_400].map(compactCount)).toEqual(["950", "1.2k", "9.9k", "12k"]);
    expect(checkedText("2026-11-12")).toBe("12 Nov");
    expect(checkedText("nope")).toBe("");
    expect(checkedText(null)).toBe("");
    const one = ratingsBySource({ place, takes: { ...rated(4, 1, 0), friends: { rating: 4, count: 1 } }, outside: [google(4, 1)] });
    expect(one.rows.map((r) => r.countText)).toEqual(["1 friend", "1 Take", "1 rating"]);
  });
});

describe("reading outside ratings", () => {
  it("calls private.place_vendor_ratings with the place and market, and keeps only good items", async () => {
    const calls: unknown[][] = [];
    const db = {
      async query<R>(text: string, values?: unknown[]) {
        calls.push([text, values]);
        return { rows: [{ items: [google(4.4), { label: "no source" }, "junk"] }] as R[] };
      },
    };
    const items = await readOutsideRatings(db, "00000000-0000-4000-8000-000000000001", "KE");
    expect(calls[0]![0]).toMatch(/private\.place_vendor_ratings\(\$1::uuid, \$2::char\(2\)\)/);
    expect(calls[0]![1]).toEqual(["00000000-0000-4000-8000-000000000001", "KE"]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ source: "fixture-vendor", label: "Google", rating: 4.4 });
  });

  it("vendor paused: the function returns [] and the page shows Takes plus the two links", async () => {
    const db = { async query<R>() { return { rows: [{ items: [] }] as R[] }; } };
    const v = ratingsBySource({ place, takes: rated(4.1, 12), outside: await readOutsideRatings(db, "x") });
    expect(v.rows.map((r) => r.source)).toEqual([PLANSY_SOURCE]);
    expect(v.links).toHaveLength(2);
  });

  it("parses a JSON string and refuses non-lists", () => {
    expect(parseOutsideRatings(JSON.stringify([google(4)]))).toHaveLength(1);
    expect(parseOutsideRatings("{bad")).toEqual([]);
    expect(parseOutsideRatings({})).toEqual([]);
    expect(parseOutsideRatings(null)).toEqual([]);
  });

  it("works on the shared fixture world: every fixture place with a vendor rating gets one labelled, unblended row", () => {
    const w = buildWorld();
    const byId = new Map(w.tables.places.map((p) => [p.id, p]));
    const ext = w.tables.place_ratings_external.slice(0, 50);
    expect(ext.length).toBeGreaterThan(0);
    for (const r of ext) {
      const p = byId.get(r.place_id)!;
      const outside: OutsideRatingInput[] = [{ source: "fixture-vendor", label: "Google", via: "third-party data", rating: r.rating, count: r.count, checkedOn: r.as_of, moreUrl: null }];
      const v = ratingsBySource({ place: { name: p.name, area: p.area }, takes: rated(3.3, 7), outside });
      const o = v.rows.find((x) => x.kind === "outside")!;
      expect(o.source).toBe("Google");
      expect(o.value).toBe(round1(r.rating));
      expect(v.rows.find((x) => x.kind === "plansy")!.value).toBe(3.3);
      expect(o.link?.href).toContain(encodeURIComponent(p.name));
    }
  });
});

describe("the UI kits' sample states say exactly what ranking says", () => {
  // packages/ui-web/src/ratings/states.ts and packages/ui-native/src/ratings/states.ts repeat these words.
  it("all three sources", () => {
    const v = ratingsBySource({ place, takes: { ...rated(4.2, 38, 0.62), friends: { rating: 4.5, count: 2 } }, outside: [google(4.4)] });
    expect(v.rows.map((r) => r.spoken)).toEqual([
      "Friends: 4.5 out of 5 from 2 friends.",
      "Plansy Takes: 4.2 out of 5 from 38 Takes, 62% backed by a visit.",
      "Google: 4.4 out of 5 from 1,210 ratings, via third-party data, checked 12 Nov.",
    ]);
    expect(cardRatingLine({ takes: rated(4.2, 38), outside: [google(4.4)] })?.spoken).toBe("4.2 out of 5 on Plansy from 38 Takes.");
  });

  it("new on Plansy with Google, and empty", () => {
    const fresh = { tonightly: { state: "new" as const, rating: null, count: 3, verifiedShare: 0 }, friends: null };
    expect(ratingsBySource({ place, takes: fresh, outside: [google(4.4)] }).rows[0]!.spoken).toBe("Plansy Takes: New on Plansy, 3 Takes so far.");
    expect(cardRatingLine({ takes: fresh, outside: [google(4.4)] })).toEqual({ text: "★ 4.4 Google (1.2k)", source: "Google", value: 4.4, spoken: "4.4 out of 5 on Google from 1,210 ratings." });
    const none = { tonightly: { state: "new" as const, rating: null, count: 0, verifiedShare: 0 }, friends: null };
    expect(ratingsBySource({ place, takes: none }).rows[0]!.spoken).toBe("Plansy Takes: No Takes yet.");
  });
});

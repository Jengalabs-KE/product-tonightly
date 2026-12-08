/**
 * The outside rating on the place page (plan/19 row 2.7): the pure parser of `private.place_vendor_ratings`
 * and the Google Maps link. No database. The route's switch cases are in src/modules/takes/test/takes.test.ts.
 */
import { describe, expect, it } from "vitest";
import { OutsideRating, PlaceRatings } from "../src/modules/takes/contract";
import { googleReviewsLink, isGooglePlaceId, outsideLink, parseOutside, safeHttps } from "../src/modules/takes/outside";

const GOOGLE_ID = "ChIJN1t_tDeuEmsRUsoyG83frY4";

const item = (over: Record<string, unknown> = {}) => ({
  source: "fixture-vendor",
  label: "Google",
  via: "third-party data",
  rating: 4.4,
  count: 1210,
  spread: { "5": 700 },
  checkedOn: "2026-11-12",
  line: "Google rating 4.4 (1,210), via third-party data, checked 12 Nov",
  moreUrl: "https://example.com/place/1",
  excerpts: [],
  ...over,
});

describe("parseOutside keeps good items", () => {
  it("reads one well-formed item into the response shape", () => {
    const o = parseOutside([item()]);
    expect(o).toEqual({
      source: "fixture-vendor",
      label: "Google",
      via: "third-party data",
      rating: 4.4,
      count: 1210,
      checkedOn: "2026-11-12",
      moreUrl: "https://example.com/place/1",
      excerpts: [],
    });
    expect(OutsideRating.safeParse(o).success).toBe(true);
  });

  it("accepts numeric text from Postgres and the function's JSON as a string", () => {
    const o = parseOutside(JSON.stringify([item({ rating: "4.36", count: "88", checkedOn: "2026-11-12T08:00:00+00:00" })]));
    expect(o).toMatchObject({ rating: 4.4, count: 88, checkedOn: "2026-11-12" });
  });

  it("gives null for nothing: empty list, null, bad JSON, an object", () => {
    expect(parseOutside([])).toBeNull();
    expect(parseOutside(null)).toBeNull();
    expect(parseOutside(undefined)).toBeNull();
    expect(parseOutside("{not json")).toBeNull();
    expect(parseOutside({ source: "x" })).toBeNull();
  });
});

describe("parseOutside drops malformed items", () => {
  it("drops items with no source, no label, no rating or a rating outside 0 to 5", () => {
    const bad = [
      null,
      7,
      "x",
      [item()],
      item({ source: undefined }),
      item({ label: "" }),
      item({ label: 3 }),
      item({ rating: null }),
      item({ rating: "abc" }),
      item({ rating: 5.5 }),
      item({ rating: -1 }),
      item({ rating: Number.NaN }),
    ];
    expect(parseOutside(bad)).toBeNull();
    expect(parseOutside([...bad, item({ rating: 3.9 })])).toMatchObject({ rating: 3.9 });
  });

  it("keeps an item with an unreadable count or date, as null", () => {
    expect(parseOutside([item({ count: -3, checkedOn: "12 Nov" })])).toMatchObject({ count: null, checkedOn: null });
    expect(parseOutside([item({ checkedOn: "2026-13-40" })])).toMatchObject({ checkedOn: null });
  });

  it("drops non-https links", () => {
    for (const bad of ["http://example.com/x", "javascript:alert(1)", "data:text/html,hi", "ftp://x.test/", "//example.com", "not a url", 42]) {
      expect(parseOutside([item({ moreUrl: bad })])?.moreUrl).toBeNull();
    }
    expect(safeHttps("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
  });

  it("drops extra fields: line, spread and anything else", () => {
    const o = parseOutside([item({ reviewerName: "Somebody", photoUrl: "https://example.com/p.jpg" })]) as Record<string, unknown>;
    expect(Object.keys(o).sort()).toEqual(["checkedOn", "count", "excerpts", "label", "moreUrl", "rating", "source", "via"]);
  });
});

describe("excerpts", () => {
  const ex = (n: number, over: Record<string, unknown> = {}) => ({
    author: "A Google Maps reviewer",
    text: `Good place number ${n}.`,
    rating: 4,
    date: `2026-11-${String(10 + n).padStart(2, "0")}`,
    ...over,
  });

  it("keeps only text, rating and date, with the fixed author line, never a reviewer's name or link", () => {
    const o = parseOutside([
      item({
        excerpts: [
          ex(1, { author: "Jane Example", name: "Jane Example", profileUrl: "https://example.com/u/1", photo: "https://example.com/u/1.jpg", handle: "@jane" }),
        ],
      }),
    ]);
    expect(o?.excerpts).toEqual([{ author: "A Google Maps reviewer", text: "Good place number 1.", rating: 4, date: "2026-11-11" }]);
    expect(JSON.stringify(o)).not.toMatch(/Jane|jane|profile|photo/);
  });

  it("keeps at most 5, in the order given", () => {
    const o = parseOutside([item({ excerpts: [1, 2, 3, 4, 5, 6, 7].map((n) => ex(n)) })]);
    expect(o?.excerpts).toHaveLength(5);
    expect(o?.excerpts.map((e) => e.text)).toEqual([1, 2, 3, 4, 5].map((n) => `Good place number ${n}.`));
  });

  it("drops excerpts with no text or overlong text; a bad rating or date becomes null", () => {
    const o = parseOutside([
      item({
        excerpts: [ex(1, { text: "" }), ex(2, { text: 9 }), ex(3, { text: "x".repeat(1001) }), null, "text", ex(4, { rating: 0, date: "soon" })],
      }),
    ]);
    expect(o?.excerpts).toEqual([{ author: "A Google Maps reviewer", text: "Good place number 4.", rating: null, date: null }]);
  });

  it("gives no excerpts when the field is missing or not a list", () => {
    expect(parseOutside([item({ excerpts: undefined })])?.excerpts).toEqual([]);
    expect(parseOutside([item({ excerpts: { a: 1 } })])?.excerpts).toEqual([]);
  });
});

describe("at most one outside source", () => {
  it("keeps the newest by checked date", () => {
    const o = parseOutside([
      item({ source: "old", checkedOn: "2026-10-01" }),
      item({ source: "new", checkedOn: "2026-11-20" }),
      item({ source: "mid", checkedOn: "2026-11-01" }),
    ]);
    expect(o?.source).toBe("new");
  });

  it("skips a malformed newer item for a good older one", () => {
    const o = parseOutside([item({ source: "new", checkedOn: "2026-11-20", rating: "n/a" }), item({ source: "old", checkedOn: "2026-10-01" })]);
    expect(o?.source).toBe("old");
  });
});

describe("Read reviews on Google Maps", () => {
  it("builds the public Maps link from a Google place ID and the name", () => {
    const l = googleReviewsLink(GOOGLE_ID, "Café & Bar");
    expect(l).toEqual({
      text: "Read reviews on Google Maps",
      source: "Google Maps",
      url: `https://www.google.com/maps/search/?api=1&query=Caf%C3%A9%20%26%20Bar&query_place_id=${GOOGLE_ID}`,
    });
  });

  it("sends nothing that is not a Google place ID", () => {
    for (const bad of ["", "short", "fxv-0001a", "id with spaces 12345", "abc/def/ghi/jkl/mno", "x".repeat(600), null, 12345]) {
      expect(isGooglePlaceId(bad)).toBe(false);
      expect(googleReviewsLink(bad, "Place")).toBeNull();
    }
  });

  it("the outside row keeps a non-Google https link, and a Google link only from the stored Google place ID", () => {
    const link = googleReviewsLink(GOOGLE_ID, "Place");
    expect(outsideLink({ label: "Google", moreUrl: "https://example.com/p" }, link)).toBe("https://example.com/p");
    // The function builds its Google link from the vendor's own ID: replaced, or dropped when there is no Google ID.
    const fromVendor = "https://www.google.com/maps/place/?q=place_id:fxv-0001a";
    expect(outsideLink({ label: "Google", moreUrl: fromVendor }, link)).toBe(link!.url);
    expect(outsideLink({ label: "Google", moreUrl: fromVendor }, null)).toBeNull();
    expect(outsideLink({ label: "Google", moreUrl: null }, link)).toBe(link!.url);
    expect(outsideLink({ label: "Other", moreUrl: null }, link)).toBeNull();
  });
});

describe("the contract", () => {
  const base = {
    placeId: "00000000-0000-4000-8000-000000000001",
    tonightly: {
      state: "new",
      label: "New on Tonightly",
      rating: null,
      count: 0,
      verifiedShare: 0,
      byLevel: { v0: 0, v1: 0, v2: 0, v3: 0 },
      spread: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
      criteria: [],
    },
    friends: null,
    removedForRules: null,
    howRatingsWork: "x",
  };
  it("an older answer without the new fields still parses", () => {
    expect(PlaceRatings.safeParse(base).success).toBe(true);
  });
  it("takes outside and reviewsLink, and refuses more than 5 excerpts", () => {
    const outside = parseOutside([item()]);
    expect(PlaceRatings.safeParse({ ...base, outside, reviewsLink: googleReviewsLink(GOOGLE_ID, "P") }).success).toBe(true);
    const six = { ...outside!, excerpts: Array.from({ length: 6 }, () => ({ author: "a", text: "t", rating: null, date: null })) };
    expect(PlaceRatings.safeParse({ ...base, outside: six }).success).toBe(false);
  });
});

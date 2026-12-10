import { describe, expect, it } from "vitest";
import { trendingRows, trendingWords } from "../hub/trending";

const place = {
  id: "00000000-0000-4000-8000-0000000000a1", name: "Test Trend Bar", category: "drinks", subcategory: null, location: { lat: -1.27, lng: 36.8 },
  areaId: null, priceBand: 2, pricePerHeadMinor: 150000, currency: "KES", status: "open", isClaimed: false, distanceM: null,
};

describe("Trending now words", () => {
  it("says the top two real counts in plain words", () => {
    expect(trendingWords([{ signal: "rsvp", count: 12 }, { signal: "save", count: 5 }, { signal: "take", count: 2 }])).toBe("12 going · 5 saves");
    expect(trendingWords([{ signal: "save", count: 1 }, { signal: "new_source", count: 1 }])).toBe("1 save · listed on 1 site");
    expect(trendingWords([{ signal: "buzz_mention", count: 7 }, { signal: "link_out", count: 3 }])).toBe("7 talking about it · 3 checked tickets or the menu");
  });
  it("words Plan pitches and picks as counts, never names", () => {
    expect(trendingWords([{ signal: "pick", count: 4 }, { signal: "pitch", count: 3 }])).toBe("picked by 4 groups · suggested in 3 plans");
    expect(trendingWords([{ signal: "pick", count: 1 }, { signal: "pitch", count: 1 }])).toBe("picked by 1 group · suggested in 1 plan");
  });
  it("leaves out a signal it has no words for", () => {
    const later = { signal: "later_signal", count: 9 } as unknown as Parameters<typeof trendingWords>[0][number];
    expect(trendingWords([later, { signal: "save", count: 2 }])).toBe("2 saves");
  });
  it("never invents a count", () => {
    expect(trendingWords([])).toBe("");
    expect(trendingWords([{ signal: "save", count: 0 }])).toBe("");
  });
});

describe("Trending now rows", () => {
  it("keeps the API's rank order and drops items without a card", () => {
    const rows = trendingRows({
      kind: "place", cityId: "00000000-0000-4000-8000-000000000001",
      items: [
        { kind: "place", rank: 2, reasons: [{ signal: "save", count: 6 }], isNew: false, place: { ...place, id: "00000000-0000-4000-8000-0000000000a2", name: "Second" }, event: null },
        { kind: "place", rank: 1, reasons: [{ signal: "save", count: 9 }], isNew: false, place, event: null },
        { kind: "place", rank: 3, reasons: [], isNew: false, place: null, event: null },
      ],
    });
    expect(rows.map((r) => [r.rank, r.item.kind === "place" ? r.item.name : ""])).toEqual([[1, "Test Trend Bar"], [2, "Second"]]);
    expect(rows[0]!.words).toBe("9 saves");
  });
  it("a cold start gives no rows", () => {
    expect(trendingRows({ kind: "event", cityId: "00000000-0000-4000-8000-000000000001", items: [] })).toEqual([]);
  });
});

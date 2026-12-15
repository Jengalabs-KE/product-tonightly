import { describe, expect, it } from "vitest";
import {
  matchesChips, searchExplore, withoutLooking,
  STALE_AFTER_DAYS, areaPointer, checkedLabel, countLabel, distanceLabel, isStale, offlineRow, openLine, rowLines, type AreaCount,
} from "../src/exploreRules";

const NOW = new Date("2026-12-15T10:00:00+03:00");

describe("countLabel: counts are rounded down, never up", () => {
  it.each([[0, "0"], [7, "7"], [8, "8"], [30, "30+"], [34, "30+"], [239, "230+"], [240, "240+"]])("%i -> %s", (n, out) => {
    expect(countLabel(n)).toBe(out);
  });
  it("never shows a number above the real count", () => {
    for (let n = 0; n < 600; n++) {
      const shown = parseInt(countLabel(n), 10);
      expect(shown).toBeLessThanOrEqual(n);
    }
  });
});

describe("stale rule", () => {
  it("is stale after more than 7 days", () => {
    expect(STALE_AFTER_DAYS).toBe(7);
    expect(isStale("2026-12-09T09:00:00+03:00", NOW)).toBe(false);
    expect(isStale("2026-12-07T09:00:00+03:00", NOW)).toBe(true);
    expect(isStale(null, NOW)).toBe(true);
  });
  it("shows a checked date", () => {
    expect(checkedLabel("2026-12-08T09:00:00+03:00")).toBe("Checked 8 Dec");
    expect(checkedLabel(null)).toBe("Not checked yet");
  });
  it("says Usually open, never Open, when stale", () => {
    expect(openLine({ openUntil: "1am", checkedAt: "2026-12-01T09:00:00+03:00" }, NOW)).toEqual({ text: "Usually open till 1am", tone: "stale" });
    expect(openLine({ openUntil: "1am", checkedAt: "2026-12-12T09:00:00+03:00" }, NOW)).toEqual({ text: "Open till 1am", tone: "open" });
  });
  it("shows nothing for open status without hours", () => {
    expect(openLine({ openUntil: null, checkedAt: "2026-12-12T09:00:00+03:00" }, NOW)).toEqual({ text: "Hours not known", tone: "unknown" });
  });
});

describe("distance gating", () => {
  it("shows the area until location is allowed", () => {
    expect(distanceLabel({ area: "Westlands", distanceM: 1200 }, false)).toBe("Westlands");
    expect(distanceLabel({ area: "Westlands", distanceM: 1200 }, true)).toBe("1.2 km");
    expect(distanceLabel({ area: "Westlands", distanceM: 450 }, true)).toBe("450 m");
    expect(distanceLabel({ area: "Westlands", distanceM: null }, true)).toBe("Westlands");
  });
  it("rowLines never carries a distance before location is allowed", () => {
    const p = { id: "p1", name: "Roof", kind: "Rooftop bar", area: "Westlands", price: "KES 1,800 pp", match: 92, reason: "Live music", openUntil: "1am", checkedAt: "2026-12-12T09:00:00+03:00", distanceM: 1200 };
    expect(rowLines(p, NOW, false).meta).toBe("Rooftop bar · Westlands · KES 1,800 pp");
    expect(rowLines(p, NOW, true).meta).toBe("Rooftop bar · 1.2 km · KES 1,800 pp");
    expect(rowLines(p, NOW, false).status.text).toBe("Open till 1am");
  });
});

describe("offline rows hide open status", () => {
  it("says when it was saved and when it was checked", () => {
    const r = offlineRow({ id: "p1", name: "Roof", kind: "Rooftop bar", area: "Westlands", checkedAt: "2026-12-08T09:00:00+03:00" }, "5:12pm");
    expect(r.status).toBe("Saved at 5:12pm · checked 8 Dec");
    expect(JSON.stringify(r)).not.toMatch(/Open/);
  });
});

describe("empty state pointer: nearest area with matches, from data", () => {
  const areas: AreaCount[] = [
    { area: "Karen", matches: 0 }, { area: "Westlands", matches: 6 }, { area: "Kilimani", matches: 2 },
  ];
  it("points at the area with most matches, not the current one", () => {
    expect(areaPointer(areas, "Karen")).toEqual({ area: "Westlands", matches: 6, text: "Westlands has 6 places with live music open now." });
  });
  it("is hidden when no area has a match", () => {
    expect(areaPointer([{ area: "Karen", matches: 0 }, { area: "CBD", matches: 0 }], "Karen")).toBeNull();
  });
  it("handles one match", () => {
    expect(areaPointer([{ area: "CBD", matches: 1 }], "Karen")?.text).toBe("CBD has 1 place with live music open now.");
  });
});

describe("chips really filter", () => {
  const sky = { id: "a", name: "Sky", kind: "Rooftop bar", area: "Westlands", price: "KES 1,800 pp", match: 90, reason: "Live music tonight", openUntil: "1am", checkedAt: "2026-12-12T09:00:00+03:00", distanceM: null };
  const shut = { ...sky, id: "b", kind: "Cafe", reason: "Quiet", openUntil: null };
  it("no chips keeps everything", () => expect([sky, shut].filter((p) => matchesChips(p, []))).toHaveLength(2));
  it("Open now needs known hours", () => expect([sky, shut].filter((p) => matchesChips(p, ["Open now"]))).toEqual([sky]));
  it("a vibe matches the kind or the reason", () => {
    expect(matchesChips(sky, ["Live music"])).toBe(true);
    expect(matchesChips(sky, ["Rooftop"])).toBe(true);
    expect(matchesChips(shut, ["Rooftop"])).toBe(false);
  });
  it("every chip must match", () => expect(matchesChips(shut, ["Open now", "Chill"])).toBe(false));
  it("display-only chips (Filters, price, 4+) never hide a place", () => expect(matchesChips(shut, ["Filters", "4+"])).toBe(true));
});
describe("pointer wording follows the chips", () => {
  it("names what is on", () => expect(areaPointer([{ area: "CBD", matches: 2 }], "Karen", "rooftop")?.text).toBe("CBD has 2 places with rooftop open now."));
  it("says just open now when no vibe is on", () => expect(areaPointer([{ area: "CBD", matches: 2 }], "Karen", null)?.text).toBe("CBD has 2 places open now."));
});
describe("small distances", () => {
  it("never shows 1000 m", () => expect(distanceLabel({ area: "W", distanceM: 995 }, true)).toBe("1.0 km"));
});

describe("search fixture", () => {
  it("reads chips out of words and lists matching places", () => {
    const r = searchExplore("rooftop live music");
    expect(r.looking).toEqual(expect.arrayContaining(["Rooftop", "Live music"]));
    expect(r.places.length).toBeGreaterThan(0);
  });
  it("says what it did not match, and finds nothing for nonsense", () => {
    const r = searchExplore("zzzz");
    expect(r.total).toBe(0);
    expect(r.unmatched).toEqual(["zzzz"]);
  });
  it("finds a dish under Also", () => expect(searchExplore("choma").also.map((a) => a.kind)).toContain("Dish"));
});

describe("removing a Looking-for chip", () => {
  it("drops the words behind the chip, including a one-word alias", () => {
    expect(withoutLooking("jazz rooftop", "Live music")).toBe("rooftop");
    expect(withoutLooking("live music rooftop", "Live music")).toBe("rooftop");
    expect(withoutLooking("rooftop", "Live music")).toBe("rooftop");
  });
});

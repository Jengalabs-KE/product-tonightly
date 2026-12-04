import { describe, expect, it } from "vitest";
import { GATE_HIKE, FOREST_WALK, NOW, plain } from "./fixtures";
import {
  ageWords, bestAtWords, bookingLook, checkedWords, dayPartWords, durationWords, factSourceLine, groupWords, isStale, kidsWords, metaLine, priceWords,
  safeHref, settingWords, sourceRows, thingHref,
} from "../words";

describe("the words of the thing-to-do page", () => {
  it("opens at /thing/<id>", () => {
    expect(thingHref("abc-123")).toBe("/thing/abc-123");
  });

  it("day parts: in the order of the day, whatever order they came in", () => {
    expect(dayPartWords(["afternoon", "morning"])).toBe("Morning and afternoon");
    expect(dayPartWords(["late", "morning", "evening"])).toBe("Morning, evening and late");
    expect(dayPartWords(["sundowner"])).toBe("Sundowner");
    expect(dayPartWords([])).toBeNull();
    expect(bestAtWords("sunset")).toBe("Best at sunset");
    expect(bestAtWords("sunrise")).toBe("Best at sunrise");
    expect(bestAtWords(null)).toBeNull();
  });

  it("how long: one length, a range in one unit, a range across units, or unknown", () => {
    expect(durationWords({ min: 120, max: 120 })).toBe("About 2 hours");
    expect(durationWords({ min: 60, max: 60 })).toBe("About 1 hour");
    expect(durationWords({ min: 45, max: 45 })).toBe("About 45 minutes");
    expect(durationWords({ min: 90, max: 120 })).toBe("1.5 to 2 hours");
    expect(durationWords({ min: 60, max: 120 })).toBe("1 to 2 hours");
    expect(durationWords({ min: 30, max: 45 })).toBe("30 to 45 minutes");
    expect(durationWords({ min: 45, max: 120 })).toBe("45 minutes to 2 hours");
    expect(durationWords({ min: null, max: 90 })).toBe("About 1.5 hours");
    expect(durationWords({ min: null, max: null })).toBeNull();
    expect(durationWords(null)).toBeNull();
  });

  it("price: free only when the row says 0 and 0; no price is 'not stated', never free", () => {
    expect(priceWords({ minMinor: 0, maxMinor: 0, currency: "KES" })).toBe("Free");
    expect(priceWords(null)).toBe("Price not stated");
    expect(priceWords(null)).not.toMatch(/free/i);
    expect(plain(priceWords({ minMinor: 0, maxMinor: 100000, currency: "KES" }))).toBe("Under KSh 1,000 a head");
    expect(plain(priceWords({ minMinor: 150000, maxMinor: 150000, currency: "KES" }))).toBe("KSh 1,500 a head");
    expect(plain(priceWords({ minMinor: 150000, maxMinor: 300000, currency: "KES" }))).toBe("KSh 1,500 to KSh 3,000 a head");
  });

  it("kids, setting, group and age", () => {
    expect(kidsWords(true)).toBe("Yes, good with kids");
    expect(kidsWords(false)).toBe("Not one for kids");
    expect(kidsWords(null)).toBe("Not known");
    expect(settingWords("outdoor", true)).toBe("Outdoors. Rain can spoil it");
    expect(settingWords("both", false)).toBe("Indoors and outdoors");
    expect(settingWords(null, null)).toBeNull();
    expect(groupWords({ min: 1, max: 20 })).toBe("Groups of 1 to 20");
    expect(groupWords({ min: null, max: 8 })).toBe("Groups of up to 8");
    expect(groupWords(null)).toBeNull();
    expect(ageWords(18)).toBe("18+ only");
    expect(ageWords(null)).toBeNull();
    expect(ageWords(0)).toBeNull();
  });

  it("how to book: walk-in is 'Just turn up'; a link opens only if it is http or https; a call invents no number", () => {
    expect(bookingLook({ method: "walk_in", url: null }, true)).toEqual({ text: "Just turn up", href: null, action: null });
    expect(bookingLook({ method: "link", url: "https://example.org/book" }, true)).toEqual({ text: "Book on their website", href: "https://example.org/book", action: "Book" });
    expect(bookingLook({ method: "link", url: "javascript:alert(1)" }, true)).toEqual({ text: "Book on their website", href: null, action: null });
    expect(bookingLook({ method: "call", url: null }, true).text).toBe("Book by phone. The number is on the place page");
    expect(bookingLook({ method: "call", url: null }, false).text).toBe("Book by phone");
    expect(bookingLook(null, false).text).toBe("Not stated. Check with the venue");
    expect(safeHref("data:text/html,x")).toBeUndefined();
    expect(safeHref("tel:+254")).toBeUndefined();
    expect(safeHref(" https://example.org/a ")).toBe("https://example.org/a");
  });

  it("check time: hours inside a day, the city date after, 'Not checked yet' with none", () => {
    expect(checkedWords("2026-12-04T09:59:00.000Z", NOW)).toBe("Checked just now");
    expect(checkedWords("2026-12-04T09:30:00.000Z", NOW)).toBe("Checked 30 minutes ago");
    expect(checkedWords("2026-12-04T07:00:00.000Z", NOW)).toBe("Checked 3 hours ago");
    expect(checkedWords("2026-12-04T09:00:00.000Z", NOW)).toBe("Checked 1 hour ago");
    expect(checkedWords("2026-12-03T08:00:00.000Z", NOW)).toBe("Checked 3 Dec");
    // 22:30 UTC on 3 Nov is already 4 Nov in Nairobi: the date is the city's, not the phone's.
    expect(checkedWords("2026-11-03T22:30:00.000Z", NOW)).toBe("Checked 4 Nov");
    expect(checkedWords(null, NOW)).toBe("Not checked yet");
    expect(checkedWords("not a date", NOW)).toBe("Not checked yet");
  });

  it("stale after 90 days, or never checked", () => {
    expect(isStale("2026-12-03T08:00:00.000Z", NOW)).toBe(false);
    expect(isStale("2026-09-05T10:00:00.000Z", NOW)).toBe(false);
    expect(isStale("2026-09-04T09:00:00.000Z", NOW)).toBe(true);
    expect(isStale(null, NOW)).toBe(true);
  });

  it("each fact row names its source; a fact with none says so", () => {
    expect(factSourceLine(FOREST_WALK, "price")).toBe("Source: Example Forest fee page");
    expect(factSourceLine(FOREST_WALK, "duration")).toBe("Source: Example Forest fee page, Plansy checks");
    expect(factSourceLine(GATE_HIKE, "price")).toBe("Source not recorded");
    expect(factSourceLine({ sources: [], factSources: { price: ["gone"] } }, "price")).toBe("Source not recorded");
  });

  it("the meta line and the source rows", () => {
    expect(plain(metaLine(FOREST_WALK))).toBe("Outdoors · Gigiri · Under KSh 1,000 a head");
    expect(metaLine(GATE_HIKE)).toBe("Outdoors · Ngong");
    expect(sourceRows(FOREST_WALK, NOW)).toEqual([
      { id: "s1", name: "Example Forest fee page", href: "https://example.org/forest/fees", checked: "Checked 3 Dec" },
      { id: "s2", name: "Plansy checks", href: null, checked: "Checked 20 Nov" },
    ]);
  });
});

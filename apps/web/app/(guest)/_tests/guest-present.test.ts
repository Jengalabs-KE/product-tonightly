import { describe, expect, it } from "vitest";
import { cleanFirstName, isGuestCard, isLinkCode, isOpenStatus } from "../_lib/guest/contract";
import { closesLine, guestPlus, heroMeta, heroTitle, leadingPhoto, namesLine, optionLetter, takesAnswers } from "../_lib/guest/present";

describe("words on the page", () => {
  it("titles like the prototype: Dinner, Friday 8pm (Nairobi time)", () => {
    expect(heroTitle({ title: "Dinner", window: { start: "2026-12-04T17:00:00Z", end: "2026-12-04T20:00:00Z" }, date: null, organiser: "Amani" })).toBe("Dinner, Friday 8pm");
    expect(heroTitle({ title: null, window: null, date: "2026-12-05", organiser: null })).toBe("Sat 5 Dec");
    expect(heroTitle({ title: null, window: null, date: null, organiser: null })).toBe("A plan");
  });
  it("meta line and count", () => {
    expect(heroMeta({ area: "Westlands", inCount: 4 })).toBe("Westlands · 4 in so far");
    expect(heroMeta({ area: null, inCount: 0 })).toBe("Be the first in");
  });
  it("closing time and option letters", () => {
    expect(closesLine({ cutoff: "2026-12-04T15:00:00Z" }, Date.parse("2026-12-04T08:00:00Z"))).toBe("Picks close at 6pm");
    expect(closesLine({ cutoff: "2026-12-05T09:00:00Z" }, Date.parse("2026-12-04T08:00:00Z"))).toBe("Picks close tomorrow at 12pm");
    expect(closesLine({ cutoff: null })).toBeNull();
    expect([0, 1, 2].map(optionLetter)).toEqual(["A", "B", "C"]);
  });
  it("names and plus guests", () => {
    expect(namesLine([])).toBe("");
    expect(namesLine(["Wanjiru"])).toBe("Wanjiru");
    expect(namesLine(["A", "B", "C"])).toBe("A, B and C");
    expect(namesLine(["A", "B", "C", "D", "E"])).toBe("A, B, C and 2 more");
    expect([0, 1, 3].map(guestPlus)).toEqual(["", "+1 guest", "+3 guests"]);
  });
  it("hero photo: the leading place that has one", () => {
    const o = (id: string, photoUrl: string | null, inn: number) => ({ pitchId: id, name: id, meta: null, photoUrl, counts: { in: inn, maybe: 0, pass: 0 }, mine: null, picked: false });
    expect(leadingPhoto([o("a", null, 5), o("b", "https://p/b.jpg", 1), o("c", "https://p/c.jpg", 3)])).toBe("https://p/c.jpg");
    expect(leadingPhoto([o("a", null, 5)])).toBeNull();
  });
});

describe("contract checks", () => {
  it("link codes and first names", () => {
    expect(isLinkCode("FRIDINNER")).toBe(true);
    for (const bad of ["abc", "../../x", "a b c d e f", "x".repeat(17)]) expect(isLinkCode(bad)).toBe(false);
    expect(cleanFirstName("  Wanjiru \n")).toBe("Wanjiru");
    expect(cleanFirstName("")).toBeNull();
    expect(cleanFirstName("x".repeat(41))).toBeNull();
    expect(cleanFirstName(42)).toBeNull();
    expect(cleanFirstName("A\u0000B")).toBe("A B");
  });
  it("a card with a wrong shape is not a card", () => {
    expect(isGuestCard(null)).toBe(false);
    expect(isGuestCard({})).toBe(false);
    expect(isGuestCard({ planId: "x" })).toBe(false);
  });
  it("the page offers in, can't, a join or a name where the API takes them: open and decided plans, not happened or ended ones", () => {
    for (const status of ["gathering", "voting", "locked", "booking", "booked"] as const) expect(takesAnswers({ status })).toBe(true);
    for (const status of ["happened", "cancelled", "expired"] as const) expect(takesAnswers({ status })).toBe(false);
  });
  it("only gathering and voting take votes", () => {
    expect(["gathering", "voting"].every((s) => isOpenStatus(s as never))).toBe(true);
    expect(["locked", "booked", "cancelled", "expired"].some((s) => isOpenStatus(s as never))).toBe(false);
  });
});

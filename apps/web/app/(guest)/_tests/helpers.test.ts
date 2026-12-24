import { describe, expect, it } from "vitest";
import { icsFile } from "../_lib/ics";
import { artFor, artForPlace, artVariant, directionsUrl, pitchMeta, placeMeta, safeHttpUrl } from "../_lib/places";
import { markPromptSeen, markSeen, promptSeen, seen } from "../_lib/prompt";
import { shown, sliderScale, totalsLine, TOTALS_NOTE } from "../_lib/vote";

describe("vote display", () => {
  it("shows a Love from the app as In, and nothing for no vote", () => {
    expect(shown("love")).toBe("in");
    expect(shown("pass")).toBe("pass");
    expect(shown(undefined)).toBeNull();
  });
  it("counts Love with In and shows totals only, never names", () => {
    expect(totalsLine({ pitchId: "x", love: 1, in: 2, maybe: 1, pass: 0, total: 4 })).toBe("3 in · 1 maybe · 0 pass");
    expect(totalsLine({ pitchId: "x", love: 0, in: 0, maybe: 0, pass: 0, total: 0 })).toBeNull();
    expect(totalsLine(undefined)).toBeNull();
  });
});

describe("time slider", () => {
  const win = { start: "2026-12-01T16:30:00Z", end: "2026-12-01T19:00:00Z" }; // 7:30–10pm Nairobi
  const s = sliderScale(win);
  it("runs two hours either side of the window", () => {
    expect(s.value).toEqual([19 * 60 + 30, 22 * 60]);
    expect(s.min).toBe(17 * 60 + 30);
    expect(s.max).toBe(24 * 60);
    expect(s.label(s.max)).toBe("12am");
  });
  it("turns slider minutes back into the same instants", () => {
    expect(s.toIso(s.value[0])).toBe("2026-12-01T16:30:00.000Z");
    expect(s.fromIso("2026-12-01T17:15:00Z")).toBe(20 * 60 + 15);
    expect(s.fromIso("2026-12-02T03:00:00Z")).toBe(s.max); // clamped
  });
  it("handles a window past midnight", () => {
    const late = sliderScale({ start: "2026-12-01T19:00:00Z", end: "2026-12-01T23:00:00Z" }); // 10pm–2am
    expect(late.max).toBe(28 * 60);
    expect(late.label(26 * 60)).toBe("2am");
  });
});

describe("places", () => {
  it("picks a brand illustration per category", () => {
    expect(artFor("food")).toBe("dinner");
    expect(artFor("nightlife/comedy")).toBe("music");
    expect(artFor(null)).toBe("dinner");
    expect([0, 1]).toContain(artVariant("Saffron Yard"));
  });
  it("gives each place one scene everywhere, and spreads food places over three", () => {
    expect(artForPlace("food", "id-1")).toEqual(artForPlace("food", "id-1"));
    const kinds = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((k) => artForPlace("food", `place-${k}`).kind));
    expect(kinds.size).toBeGreaterThan(1);
    expect(artForPlace("drinks", "x").kind).toBe("rooftop");
  });
  it("writes a short meta line", () => {
    expect(placeMeta({ category: "food", pricePerHeadMinor: 240000, currency: "KES", priceBand: 2 })).toBe("Food · about KSh 2,400 a head");
    expect(placeMeta({ category: "drinks", pricePerHeadMinor: null, currency: null, priceBand: 2 })).toBe("Drinks · KSh KSh");
  });
  it("puts an event's day and time first", () => {
    expect(pitchMeta({ category: "events", pricePerHeadMinor: null, currency: null, priceBand: null, startsAt: "2026-12-04T18:00:00Z" })).toBe("Fri 4 Dec, 9pm · Events");
  });
  it("lets only web links out", () => {
    expect(safeHttpUrl("https://tickets.example/x")).toBe("https://tickets.example/x");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("not a url")).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
  it("sends only coordinates to the map app", () => {
    expect(directionsUrl(-1.2649, 36.8028)).toBe("https://www.google.com/maps/dir/?api=1&destination=-1.264900,36.802800");
  });
});

describe("calendar file", () => {
  const text = icsFile({ uid: "plan-1", title: "Dinner, at Saffron; Yard", start: "2026-12-01T16:30:00Z", end: "2026-12-01T19:00:00Z", location: "1 Long Road\nWestlands", now: new Date("2026-11-30T00:00:00Z") });
  it("has the event in UTC with escaped text", () => {
    expect(text).toContain("DTSTART:20261201T163000Z");
    expect(text).toContain("DTEND:20261201T190000Z");
    expect(text).toContain("SUMMARY:Dinner\\, at Saffron\\; Yard");
    expect(text).toContain("LOCATION:1 Long Road\\nWestlands");
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("never lets a title start a new line in the file", () => {
    const t = icsFile({ uid: "u", title: "Dinner\r\nATTENDEE:x", start: "2026-12-01T16:30:00Z", end: "2026-12-01T19:00:00Z" });
    expect(t).toContain("SUMMARY:Dinner\\nATTENDEE:x");
    expect(t.split("\r\n").some((l) => l.startsWith("ATTENDEE"))).toBe(false);
  });
  it("folds long lines at 75 octets", () => {
    const long = icsFile({ uid: "u", title: "x".repeat(200), start: "2026-12-01T16:30:00Z", end: "2026-12-01T19:00:00Z" });
    for (const line of long.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("get-the-app prompt", () => {
  function fakeStore() {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  }
  it("shows once per Plan", () => {
    const s = fakeStore();
    expect(promptSeen("p1", s)).toBe(false);
    markPromptSeen("p1", s);
    expect(promptSeen("p1", s)).toBe(true);
    expect(promptSeen("p2", s)).toBe(false);
  });
  it("keeps each list apart (prompt, moon, joined links)", () => {
    const s = fakeStore();
    markSeen("moon", "p1", s);
    expect(seen("moon", "p1", s)).toBe(true);
    expect(seen("joined", "p1", s)).toBe(false);
    expect(promptSeen("p1", s)).toBe(false);
  });
  it("copes with junk or no storage", () => {
    const s = fakeStore();
    s.setItem("tn.guest.app-prompt.v1", "{not json");
    expect(promptSeen("p1", s)).toBe(false);
    expect(promptSeen("p1", null)).toBe(false);
    expect(() => markPromptSeen("p1", null)).not.toThrow();
  });
});

describe("vote totals note (founder decision #4)", () => {
  it("says plainly that a small plan's totals can show how each person voted", () => {
    expect(TOTALS_NOTE).toMatch(/small plan, the totals can show how each person voted/);
    expect(TOTALS_NOTE).not.toMatch(/anonymous|no names/i);
  });
});

import { cardMatch, matchText, SHOW_MATCH_PERCENT } from "../hub/cards";
import { describe, expect, it } from "vitest";
import { parseHours, openState, weekLines } from "../hub/hours";
import { agoText, cityTime, dayWord, nightOf, whenText } from "../hub/time";
import { artFor, brandWords, checked, eventPrice, flagBadge, flagBadges, money, priceText, travelText } from "../hub/words";
import { tonightWindow, weekendWindow } from "../hub/feeds";
import { visibleBadges } from "../components/ItemCard";

// Mon 30 Nov 2026, 18:30 in Nairobi (15:30 UTC).
const NOW = new Date("2026-11-30T15:30:00Z");

describe("money and prices", () => {
  it("shows shillings with a non-breaking space and no cents", () => {
    expect(money(275000, "KES")).toBe("KSh 2,750");
    expect(money(null)).toBeNull();
    expect(priceText({ pricePerHeadMinor: 190000, currency: "KES" })).toBe("KSh 1,900 a head");
    expect(priceText({ priceBand: 3 })).toBe("Upmarket");
    expect(eventPrice(0)).toBe("Free entry");
    expect(eventPrice(null)).toBe("Price not listed");
  });
});

describe("flags in words", () => {
  it("names the allergy that is not confirmed, never says safe", () => {
    expect(flagBadge("unconfirmed:allergy:peanut")).toEqual({ text: "Peanut allergy: not confirmed", tone: "warning", icon: "warning" });
    expect(flagBadge("unconfirmed:allergy:tree_nut")?.text).toBe("Tree nut allergy: not confirmed");
    expect(flagBadge("unconfirmed:diet:vegetarian")?.text).toBe("Vegetarian: not confirmed");
    expect(flagBadge("adults_only")?.text).toBe("18+");
    expect(flagBadge("hours_unknown")?.text).toBe("Hours not checked yet");
  });
  it("shows an unknown flag rather than dropping it", () => {
    expect(flagBadge("some_new_flag")?.text).toBe("Some new flag");
  });
  it("leaves out flags said elsewhere, and duplicates", () => {
    expect(flagBadges(["no_live_info", "unconfirmed", "offer", "offer"]).map((b) => b.text)).toEqual(["Offer"]);
  });
});

describe("badges on cards", () => {
  it("shows every warning, warnings first, and caps only calm badges", () => {
    const list = flagBadges(["opening_soon", "adults_only", "offer", "unconfirmed:diet:vegetarian", "unconfirmed:allergy:peanut", "unconfirmed:allergy:tree_nut", "hours_unknown"]);
    const { shown, more } = visibleBadges(list, 1);
    expect(shown.slice(0, 4).map((b) => b.text)).toEqual(["Vegetarian: not confirmed", "Peanut allergy: not confirmed", "Tree nut allergy: not confirmed", "Hours not checked yet"]);
    expect(shown).toHaveLength(5);
    expect(more).toBe(2);
  });
});

describe("freshness", () => {
  it("is fresh within the check interval and amber after it", () => {
    expect(checked("2026-11-28T15:30:00Z", "place", NOW)).toEqual({ text: "Checked 2 days ago", stale: false });
    expect(checked("2026-10-01T15:30:00Z", "place", NOW).stale).toBe(true);
    expect(checked("2026-11-27T15:30:00Z", "event", NOW).stale).toBe(true);
    expect(checked(null, "place", NOW)).toEqual({ text: "Not checked yet", stale: true });
  });
  it("words ages simply", () => {
    expect(agoText("2026-11-30T13:30:00Z", NOW)).toBe("Checked 2h ago");
    expect(agoText("2026-11-29T15:30:00Z", NOW)).toBe("Checked yesterday");
  });
});

describe("the brand on screens", () => {
  it("says Plansy where server text still has the old name", () => {
    expect(brandWords("Tonightly checks")).toBe("Plansy checks");
    expect(brandWords("New on Tonightly")).toBe("New on Plansy");
  });
});

describe("travel", () => {
  it("walks short trips and says where it measures from", () => {
    expect(travelText({ travel_min: 4, distance_km: 0.45, from: "device" })).toBe("6 min walk");
    expect(travelText({ travel_min: 12, distance_km: 2.7, from: "city" })).toBe("12 min drive from the city centre");
    expect(travelText({})).toBeNull();
  });
});

describe("illustrations stand in for photos", () => {
  it("picks one from the category", () => {
    expect(artFor("drinks", "rooftop-bar")).toBe("rooftop");
    expect(artFor("food", "cafe")).toBe("cafe");
    expect(artFor("business", null)).toBe("expo");
  });
});

describe("times in Nairobi", () => {
  it("calls the evening tonight, early hours part of the night before, and names later days", () => {
    expect(dayWord(new Date("2026-11-30T17:00:00Z"), NOW)).toBe("Tonight");
    expect(dayWord(new Date("2026-11-30T23:30:00Z"), NOW)).toBe("Tonight"); // 2:30am Tuesday
    expect(dayWord(new Date("2026-12-01T17:00:00Z"), NOW)).toBe("Tomorrow");
    expect(dayWord(new Date("2026-12-05T17:00:00Z"), NOW)).toBe("Sat 5 Dec");
    expect(whenText("2026-11-30T17:00:00Z", "2026-11-30T20:00:00Z", NOW)).toBe("Tonight · 8pm\u00A0–\u00A011pm");
    expect(nightOf(new Date("2026-11-30T23:30:00Z"))).toBe("2026-11-30");
  });
  it("runs tonight until 5am and the weekend from Friday 5pm", () => {
    expect(tonightWindow(NOW).to.toISOString()).toBe(cityTime("2026-12-01", 5).toISOString());
    const w = weekendWindow(NOW);
    expect(w.from.toISOString()).toBe(cityTime("2026-12-04", 17).toISOString());
    expect(w.to.toISOString()).toBe(cityTime("2026-12-07", 5).toISOString());
    // On Saturday the window started yesterday: it runs from now.
    const sat = new Date("2026-12-05T09:00:00Z");
    expect(weekendWindow(sat).from.getTime()).toBeLessThan(sat.getTime());
  });
});

describe("opening hours", () => {
  it("reads the schema's shape and B09's shape", () => {
    expect(parseHours({ mon: [["08:00", "22:00"]] })?.[0]?.ranges).toEqual([[480, 1320]]);
    expect(parseHours({ "0": ["08:00-22:00"] })?.[0]?.ranges).toEqual([[480, 1320]]);
  });
  it("is unknown rather than guessed when the shape is odd", () => {
    expect(parseHours(null)).toBeNull();
    expect(parseHours({ mon: "all day" })).toBeNull();
    expect(openState({ special: [] }, NOW)).toBeNull();
  });
  it("handles a night that runs past midnight", () => {
    const h = { mon: [["16:00", "02:00"]], tue: [["16:00", "02:00"]] };
    expect(openState(h, NOW)).toMatchObject({ open: true, text: "Open now · until 2am" });
    expect(openState(h, new Date("2026-11-30T22:30:00Z"))?.open).toBe(true); // 1:30am Tuesday, Monday's night
    expect(openState(h, new Date("2026-12-01T06:00:00Z"))).toMatchObject({ open: false, text: "Closed now · opens 4pm" });
  });
  it("a closed-today special wins over the weekly hours", () => {
    const h = { mon: [["08:00", "23:00"]], special: [{ date: "2026-11-30", ranges: [], note: "Closed for renovation" }] };
    expect(openState(h, NOW)).toEqual({ open: false, text: "Closed today · Closed for renovation" });
    expect(openState({ mon: [["08:00", "12:00"]], special: [{ date: "2026-11-30", ranges: [["17:00", "22:00"]], note: "" }] }, NOW)?.open).toBe(true);
  });
  it("last night's late hours count before today's special, and a special last night replaces them", () => {
    const h = { sun: [["16:00", "02:00"]], mon: [["16:00", "02:00"]], special: [{ date: "2026-11-30", ranges: [], note: "Closed" }] };
    // 00:30 Monday (Sunday night still open) although Monday is a closed day.
    expect(openState(h, new Date("2026-11-29T21:30:00Z"))?.open).toBe(true);
    // 00:30 Tuesday after a closed Monday: Monday's weekly late hours don't apply.
    expect(openState(h, new Date("2026-11-30T21:30:00Z"))?.open).toBe(false);
  });
  it("lists the week, Monday first", () => {
    expect(weekLines({ mon: [["08:00", "22:00"]] })?.[0]).toMatchObject({ day: "Monday", text: "8am – 10pm" });
    expect(weekLines({ mon: [["08:00", "22:00"]] })?.[6]?.text).toBe("Closed");
  });
  it("shows a day that was not read as not known, never as closed", () => {
    // Monday open, Tuesday not read (null), Wednesday closed ([]), Thursday left out (closed).
    const h = { "0": ["12:00-22:00"], "1": null, "2": [], "4": ["12:00-22:00"] };
    expect(weekLines(h)?.slice(0, 4).map((l) => l.text)).toEqual(["12pm – 10pm", "Not known", "Closed", "Closed"]);
    // Tuesday 3pm: the day is not known, so neither "open" nor "closed".
    expect(openState(h, new Date("2026-12-01T12:00:00Z"))).toBeNull();
    // Monday 11pm: closed, and no next opening is named, because it may be Tuesday.
    expect(openState(h, new Date("2026-11-30T20:00:00Z"))).toEqual({ open: false, text: "Closed now" });
    // Wednesday 1am: Tuesday's night may still be running. Wednesday 3pm: closed, opens Friday.
    expect(openState(h, new Date("2026-12-01T22:00:00Z"))).toBeNull();
    expect(openState(h, new Date("2026-12-02T12:00:00Z"))).toEqual({ open: false, text: "Closed now · opens Friday 12pm" });
    // A special entry for that Tuesday answers for the day.
    const s = { ...h, special: [{ date: "2026-12-01", ranges: [], note: "" }] };
    expect(openState(s, new Date("2026-12-01T12:00:00Z"))).toEqual({ open: false, text: "Closed today" });
  });
});

describe("cardMatch (T23)", () => {
  const signals = { taste: 0.7 };
  it("draws the engine's score and reason with the percentage on", () => {
    expect(matchText(cardMatch({ score: 0.624, reason: "0.8 km away · open now", signals }, "food"), true)).toBe("62% match · 0.8 km away · open now");
    expect(matchText({ percent: 62, reason: null }, true)).toBe("62% match");
  });
  it("draws the reason only while the percentage is off, which is how it ships", () => {
    expect(SHOW_MATCH_PERCENT).toBe(false);
    expect(matchText(cardMatch({ score: 0.624, reason: "0.8 km away · open now", signals }, "food"))).toBe("0.8 km away · open now");
    expect(matchText({ percent: 62, reason: null })).toBeNull();
  });
  it("draws no percentage without a personal taste signal", () => {
    expect(matchText(cardMatch({ score: 0.55, reason: "Westlands", signals: { taste: null } }, "food"), true)).toBe("Westlands");
    expect(matchText(cardMatch({ score: 0.55, reason: "Westlands" }, "food"), true)).toBe("Westlands");
  });
  it("draws nothing for a missing or unreadable match, or a reason that is only the category", () => {
    for (const m of [undefined, null, "x", {}, { score: 7, reason: "", signals }, { score: 0.5, reason: "food", signals: {} }]) expect(cardMatch(m, "food")).toBeNull();
    expect(cardMatch({ reason: "other" }, null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseAsk } from "../lib/ask";
import { artFor, clock, dayLabel, freshness, kindLabel, money, placeHref, priceLine, slugify, whenLabel } from "../lib/format";
import { dayText, openState, parseHours, rangesText } from "../lib/hours";
import { placeJsonLd } from "../lib/structured";
import { safeHttpUrl } from "../lib/safe-url";
import { safeJson } from "../lib/structured";
import { shownVote, tallyText, VOTE_TOTALS_NOTE } from "../lib/votes";
import { cityDate, wallToIso } from "../lib/time";
import { windowRange } from "../lib/windows";
import { deadlineChoices } from "../plan/PlanSections";
import { safeNext } from "../session/SignIn";

describe("money and labels", () => {
  it("shows whole shillings with the local symbol", () => {
    expect(money(240000, "KES")).toBe("KSh 2,400");
    expect(money(0, "KES")).toBe("KSh 0");
    expect(money(null, "KES")).toBeNull();
    expect(money(1999, "USD")).toBe("$ 20");
  });
  it("prefers the price a head, then the band", () => {
    expect(priceLine({ pricePerHeadMinor: 180000, currency: "KES", priceBand: 2 })).toBe("KSh 1,800 a head");
    expect(priceLine({ pricePerHeadMinor: null, currency: null, priceBand: 3 })).toBe("$$$");
    expect(priceLine({ pricePerHeadMinor: null, currency: null, priceBand: null })).toBeNull();
  });
  it("names kinds in sentence case", () => {
    expect(kindLabel("food", "street-food")).toBe("Street food");
    expect(kindLabel("hospitality", null)).toBe("Hotels and days out");
    expect(artFor("drinks", "rooftop-bar")).toBe("rooftop");
    expect(artFor("business")).toBe("expo");
  });
  it("makes readable, safe URLs", () => {
    expect(slugify("Kiko's Kitchen & Bar")).toBe("kiko-s-kitchen-bar");
    expect(slugify("Café Ñandú")).toBe("cafe-nandu");
    expect(placeHref({ id: "x", name: "!!!" })).toBe("/places/x/place");
  });
});

describe("times in Nairobi", () => {
  const friday = new Date("2026-12-04T09:00:00Z"); // Fri 4 Dec, 12:00 in Nairobi
  it("formats clock and day", () => {
    expect(clock("2026-12-04T16:30:00Z")).toBe("7:30pm");
    expect(clock("2026-12-04T17:00:00Z")).toBe("8pm");
    expect(dayLabel("2026-12-04T17:00:00Z")).toBe("Fri 4 Dec");
  });
  it("says tonight, tomorrow or the day", () => {
    expect(whenLabel("2026-12-04T17:00:00Z", friday)).toBe("Tonight · 8pm");
    expect(whenLabel("2026-12-04T08:00:00Z", friday)).toBe("Today · 11am");
    expect(whenLabel("2026-12-05T17:00:00Z", friday)).toBe("Tomorrow · 8pm");
    expect(whenLabel("2026-12-07T17:00:00Z", friday)).toBe("Mon 7 Dec · 8pm");
    expect(whenLabel("2026-12-04T21:30:00Z", friday)).toBe("Tonight · 12:30am");
    // At 2am Saturday: the night is still Friday's; Saturday evening is named, not "tomorrow".
    const twoAm = new Date("2026-12-04T23:00:00Z");
    expect(whenLabel("2026-12-04T23:30:00Z", twoAm)).toBe("Tonight · 2:30am");
    expect(whenLabel("2026-12-05T19:00:00Z", twoAm)).toBe("Sat 5 Dec · 10pm");
  });
  it("builds wall-clock instants, past midnight too", () => {
    expect(wallToIso("2026-12-04", 19 * 60)).toBe("2026-12-04T16:00:00.000Z");
    expect(wallToIso("2026-12-04", 25 * 60)).toBe("2026-12-04T22:00:00.000Z");
    expect(cityDate(new Date("2026-12-04T22:30:00Z"))).toBe("2026-12-05");
  });
  // The shared windows (lib/windows.ts; more in windows.test.ts). Tonight is 5pm to 5am, no longer from 3pm.
  it("tonight runs from 5pm (or from now, once the night has started) to 5am", () => {
    expect(windowRange("tonight", friday)).toEqual({ from: "2026-12-04T14:00:00.000Z", to: "2026-12-05T02:00:00.000Z" });
    const late = new Date("2026-12-04T19:00:00Z");
    expect(windowRange("tonight", late).from).toBe("2026-12-04T19:00:00.000Z");
  });
  it("the weekend is Friday 5pm to Monday 5am", () => {
    const tue = new Date("2026-12-01T09:00:00Z");
    expect(windowRange("weekend", tue)).toEqual({ from: "2026-12-04T14:00:00.000Z", to: "2026-12-07T02:00:00.000Z" });
  });
  it("freshness turns stale after the check interval", () => {
    const now = new Date("2026-12-04T09:00:00Z");
    expect(freshness("2026-12-04T07:00:00Z", "event", now)).toEqual({ text: "Checked 2h ago", stale: false });
    expect(freshness("2026-11-20T09:00:00Z", "event", now).stale).toBe(true);
    expect(freshness("2026-11-20T09:00:00Z", "place", now).stale).toBe(false);
    expect(freshness(null, "place", now)).toEqual({ text: "Not checked yet", stale: true });
  });
});

describe("voting deadline choices", () => {
  it("offers only times ahead of now and before the start, with the day when it isn't today", () => {
    const now = Date.parse("2026-11-30T07:00:00Z"); // Mon 10am Nairobi
    const c = deadlineChoices("2026-12-01T16:00:00Z", now); // Tue 7pm
    expect(c.map((x) => x.label)).toEqual(["In 1 hour", "In 3 hours", "6 hours before it starts", "2 hours before it starts", "30 minutes before it starts"]);
    expect(c[0]!.text).toBe("In 1 hour (11am)");
    expect(c[2]!.text).toBe("6 hours before it starts (Tue 1pm)");
    const soon = deadlineChoices("2026-11-30T08:00:00Z", now); // starts in an hour
    expect(soon.map((x) => x.label)).toEqual(["30 minutes before it starts"]);
  });
});

describe("opening hours", () => {
  const hours = { "0": ["12:00-22:30"], "4": ["12:00-02:00"], "6": [] };
  it("reads the API's shape and refuses anything else", () => {
    expect(parseHours(hours)?.[4]?.ranges).toEqual([[720, 1560]]);
    expect(parseHours({ mon: [["08:00", "22:00"]] })).toBeNull();
    expect(parseHours({ "0": ["noon till late"] })).toBeNull();
    expect(parseHours(null)).toBeNull();
    expect(rangesText([[720, 1560]])).toBe("12pm – 2am");
  });
  it("knows open now, including past midnight", () => {
    // Fri 4 Dec 2026 is day 4 (Monday = 0).
    expect(openState(hours, new Date("2026-12-04T17:00:00Z"))).toEqual({ open: true, text: "Open now · until 2am" });
    // Sat 01:00 Nairobi: still Friday's late opening.
    expect(openState(hours, new Date("2026-12-04T22:00:00Z"))?.open).toBe(true);
    expect(openState(hours, new Date("2026-12-04T06:00:00Z"))).toEqual({ open: false, text: "Closed now · opens 12pm" });
    expect(openState(hours, new Date("2026-12-06T09:00:00Z"))?.text).toBe("Closed now · opens tomorrow 12pm");
    expect(openState(null)).toBeNull();
  });
  it("shows a day that was not read as not known, never as closed", () => {
    // Monday open, Tuesday not read (null), Wednesday closed ([]), Thursday left out (closed).
    const h = { "0": ["12:00-22:00"], "1": null, "2": [], "4": ["12:00-22:00"] };
    expect(parseHours(h)?.slice(0, 4).map(dayText)).toEqual(["12pm – 10pm", "Not known", "Closed", "Closed"]);
    // Tuesday 3pm: the day is not known, so neither "open" nor "closed".
    expect(openState(h, new Date("2026-12-01T12:00:00Z"))).toBeNull();
    // Monday 11pm: closed, and no next opening is named, because it may be Tuesday.
    expect(openState(h, new Date("2026-11-30T20:00:00Z"))).toEqual({ open: false, text: "Closed now" });
    // Wednesday 1am: Tuesday's night may still be running. Wednesday 3pm: closed, opens Friday.
    expect(openState(h, new Date("2026-12-01T22:00:00Z"))).toBeNull();
    expect(openState(h, new Date("2026-12-02T12:00:00Z"))).toEqual({ open: false, text: "Closed now · opens Friday 12pm" });
  });
});

describe("search engine data", () => {
  const place = { id: "p", name: "Fixture", category: "food", status: "open", location: { lat: -1.28, lng: 36.8 }, hours: { "0": ["12:00-22:00"], "1": null } };
  it("claims no hours for a week with a day that was not read", () => {
    const of = (hours: unknown) => JSON.parse(placeJsonLd({ ...place, hours } as never, null, "https://example.test/places/p"));
    expect(of(place.hours).openingHoursSpecification).toBeUndefined();
    expect(of({ "0": ["12:00-22:00"], "1": [] }).openingHoursSpecification).toHaveLength(1);
  });
});

describe("Ask parsing (level 1, our data)", () => {
  const isArea = (w: string) => ["westlands", "kilimani", "karen"].includes(w);
  it("finds the kind, party size, time and area", () => {
    const a = parseAsk("Rooftop for 6 tonight in Westlands", isArea);
    expect(a).toMatchObject({ category: "drinks", partySize: 6, when: "tonight", areaWord: "westlands", name: null });
    expect(a.kinds).toContain("rooftop");
  });
  it("reads budgets like 'under 3k'", () => {
    expect(parseAsk("dinner in kilimani under 3k", isArea)).toMatchObject({ category: "food", budgetMinor: 300000, areaWord: "kilimani" });
    expect(parseAsk("lunch under KSh 1,500", isArea).budgetMinor).toBe(150000);
  });
  it("treats leftover words as a name and asks for events when it is about what's on", () => {
    expect(parseAsk("Lantern House", isArea)).toMatchObject({ name: "lantern house", category: null });
    expect(parseAsk("live music tonight", isArea)).toMatchObject({ wantsEvents: true, category: "nightlife" });
    expect(parseAsk("dinner for six", isArea).partySize).toBe(6);
    expect(parseAsk("places I know in karen", isArea).when).toBeNull();
  });
});

describe("safety", () => {
  it("never redirects to another site after sign-in", () => {
    expect(safeNext("/plans/1")).toBe("/plans/1");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("/sign-in?next=/x")).toBe("/");
    expect(safeNext(null)).toBe("/");
    expect(safeNext("/\t/evil.example")).toBe("/");
    expect(safeNext("/\n/evil.example")).toBe("/");
    expect(safeNext("/%09/evil.example")).toBe("/%09/evil.example");
    expect(safeNext("/plans/new?placeId=abc")).toBe("/plans/new?placeId=abc");
  });
  it("only plain web links from listing data", () => {
    expect(safeHttpUrl("https://venue.example/menu")).toBe("https://venue.example/menu");
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,hi")).toBeNull();
    expect(safeHttpUrl("www.venue.example")).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
  it("structured data can never close its script tag", () => {
    const out = safeJson({ name: "</script><script>alert(1)</script>", x: "a b" });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain(" ");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});

// Founder decisions #17 (three votes in the app) and #4 (live totals; small plans are not anonymous).
describe("Huddle votes on the web", () => {
  it("shows three votes: a stored Love shows as In", () => {
    expect(shownVote("love")).toBe("in");
    expect(shownVote("maybe")).toBe("maybe");
    expect(shownVote(null)).toBeNull();
  });
  it("totals have no Love: a stored Love counts as In", () => {
    expect(tallyText({ love: 1, in: 2, maybe: 1, pass: 0, total: 4 })).toBe("3 in · 1 maybe");
    expect(tallyText({ in: 0, maybe: 0, pass: 2, total: 2 })).toBe("2 pass");
    expect(tallyText({ in: 0, maybe: 0, pass: 0, total: 0 })).toBeNull();
    expect(tallyText(undefined)).toBeNull();
  });
  it("says plainly that totals in a small plan can show how others voted", () => {
    expect(VOTE_TOTALS_NOTE).toMatch(/small plan/i);
    expect(VOTE_TOTALS_NOTE).toMatch(/how each person voted/i);
    expect(VOTE_TOTALS_NOTE).not.toMatch(/no names|anonymous/i);
  });
});

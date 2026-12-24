import { describe, expect, it } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { signInErrorText } from "../_lib/errors";
import { checklist, checklistDone } from "../_lib/checklist";
import { ago, dueIn, looksLikePhone, maskPhone, money, parseShillings, phoneForApi, slotText } from "../_lib/format";
import { checkHours, checkSpecialDays, clock, fromEdit, summarise, toEdit } from "../_lib/hours";
import { bookingNeedsYou, bookingStatus } from "../_lib/labels";
import { checkListing } from "../_lib/rules";
import type { Listing, WeekHours } from "../_lib/types";

const week = (d: Partial<Record<string, string[]>>): WeekHours => ({ "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [], ...d }) as WeekHours;

describe("hours", () => {
  it("round-trips the API shape, closed days included", () => {
    const h = week({ "0": ["12:00-22:30"], "4": ["12:00-15:00", "18:00-02:00"] });
    const e = toEdit(h);
    expect(e[1]!.closed).toBe(true);
    expect(e[4]!.ranges).toEqual([{ open: "12:00", close: "15:00" }, { open: "18:00", close: "02:00" }]);
    expect(fromEdit(e)).toEqual(h);
  });
  it("accepts past midnight, refuses overlaps, same times and bad times", () => {
    const e = toEdit(week({ "0": ["18:00-02:00"] }));
    expect(checkHours(e)).toEqual([]);
    e[0]!.ranges.push({ open: "01:00", close: "03:00" });
    e[0]!.ranges[0] = { open: "18:00", close: "23:00" };
    expect(checkHours(e)).toEqual([]);
    e[0]!.ranges.push({ open: "22:00", close: "23:30" });
    expect(checkHours(e).map((p) => p.text)).toEqual(["Monday: two opening times overlap."]);
    expect(checkHours(toEdit(week({ "2": ["10:00-10:00"] })))[0]!.text).toMatch(/same/);
    const bad = toEdit(null);
    bad[3] = { day: 3, closed: false, ranges: [{ open: "25:00", close: "10:00" }] };
    expect(checkHours(bad)[0]!.text).toMatch(/Thursday: use times/);
  });
  it("summarises runs of days in plain words", () => {
    expect(summarise(week({ "0": ["12:00-22:30"], "1": ["12:00-22:30"], "2": ["12:00-22:30"], "3": ["12:00-22:30"], "4": ["12:00-00:00"], "5": ["12:00-00:00"], "6": ["11:00-21:30"] })))
      .toEqual(["Mon – Thu: noon – 10:30pm", "Fri – Sat: noon – midnight", "Sun: 11am – 9:30pm"]);
    expect(clock("09:05")).toBe("9:05am");
  });
  it("checks special days: past dates, repeats and bad times", () => {
    expect(checkSpecialDays([{ date: "2026-12-25", ranges: [], note: "Christmas" }], "2026-12-01")).toEqual([]);
    expect(checkSpecialDays([{ date: "2026-11-01", ranges: [], note: null }], "2026-12-01")[0]).toMatch(/passed/);
    expect(checkSpecialDays([{ date: "2026-12-25", ranges: [], note: null }, { date: "2026-12-25", ranges: [], note: null }], "2026-12-01")[0]).toMatch(/twice/);
    expect(checkSpecialDays([{ date: "2026-12-26", ranges: ["noon-6pm"], note: null }], "2026-12-01")[0]).toMatch(/use times/);
  });
});

describe("listing rules", () => {
  const today = "2026-12-01";
  const tags = ["parking", "live-music"];
  it("accepts a good edit", () => {
    expect(checkListing({ phone: "0712 345 678", website: "https://saffron.example.co.ke", instagram: "@saffron.yard", priceBand: 3, pricePerHeadMinor: 180000, groupCapacity: 20, ageLimit: 18, tags: ["parking"] }, today, tags)).toEqual({});
  });
  it("names the field that is wrong, in plain words", () => {
    const e = checkListing({ phone: "call us", website: "http://x.com", instagram: "my venue!", priceBand: 5, groupCapacity: 1, ageLimit: 30, tags: ["spa"], reopensOn: "2026-11-01" }, today, tags);
    expect(Object.keys(e).sort()).toEqual(["ageLimit", "groupCapacity", "instagram", "phone", "priceBand", "reopensOn", "tags", "website"]);
  });
  it("keeps phone numbers out of the description and closed-for-good out of the editor", () => {
    expect(checkListing({ description: "Call 0712 345 678 to book" }, today, tags).description).toMatch(/contact fields/);
    expect(checkListing({ status: "closed_permanently" as never }, today, tags).status).toMatch(/request/);
  });
  it("refuses badly shaped hours", () => {
    expect(checkListing({ hours: { "0": ["9-5"] } as never }, today, tags).hours).toBeTruthy();
    expect(checkListing({ hours: { "7": [] } as never }, today, tags).hours).toBeTruthy();
    expect(checkListing({ hours: week({ "0": ["10:00-10:00"] }) }, today, tags).hours).toBeTruthy();
  });
});

describe("checklist", () => {
  const base: Listing = {
    placeId: "p", name: "Saffron Yard", category: "food", subcategory: null, address: null, areaName: null, currency: "KES", role: "owner",
    fields: { hours: week({ "0": ["12:00-22:00"] }), specialDays: [], status: "open", reopensOn: null, phone: null, whatsapp: null, website: null, instagram: null, bookingMethod: "whatsapp", priceBand: null, pricePerHeadMinor: null, groupCapacity: null, ageLimit: null, description: null, tags: [], parkingNote: null, securityNote: null },
    sources: { hours: { kind: "open", label: "Overture Maps", at: null }, bookingMethod: { kind: "venue", label: "You", at: "2026-12-01T10:00:00Z" } },
    photos: [], tagOptions: [], lastVerified: null, stale: [], menu: { items: 4, confirmed: 2, updatedAt: null },
  };
  it("counts only what the venue set itself as done", () => {
    const items = checklist(base);
    expect(items.map((i) => [i.key, i.done])).toEqual([["hours", false], ["booking", true], ["photos", false], ["menu", true], ["allergens", false]]);
    expect(items[0]!.detail).toMatch(/another source/);
    expect(items[4]!.detail).toBe("2 of 4 confirmed");
    expect(checklistDone(items)).toBe(2);
  });
  it("marks stale hours as to do", () => {
    const l = { ...base, sources: { ...base.sources, hours: { kind: "venue" as const, label: "You", at: "2026-01-01T00:00:00Z" } }, stale: ["hours" as const] };
    expect(checklist(l)[0]!.detail).toBe("Not checked in 30 days");
  });
});

describe("format and labels", () => {
  it("shows times in Nairobi", () => {
    expect(slotText("2026-12-04T17:00:00Z")).toBe("Fri 4 Dec · 8:00pm");
  });
  it("money, shillings, masks and clocks", () => {
    expect(money(180000)).toBe("KSh 1,800");
    expect(parseShillings("1,800")).toBe(180000);
    expect(parseShillings("")).toBeNull();
    expect(parseShillings("12.5")).toBeNaN();
    expect(maskPhone("+254 712 345 214")).toBe("+254 7•• •• 5214");
    const now = Date.parse("2026-12-01T12:00:00Z");
    expect(ago("2026-11-29T12:00:00Z", now)).toBe("2 days ago");
    expect(dueIn("2026-12-02T11:00:00Z", now)).toBe("in 23 hours");
    expect(dueIn("2026-12-01T11:00:00Z", now)).toBe("overdue");
  });
  it("words every booking state, and flags the ones waiting on the venue", () => {
    expect(bookingStatus("confirmed").text).toBe("Confirmed");
    expect(bookingStatus("counter_offered").text).toBe("Other time offered");
    expect(bookingStatus("sent").text).toBe("New request");
    expect(bookingNeedsYou({ state: "waiting" } as never)).toBe(true);
    expect(bookingNeedsYou({ state: "confirmed" } as never)).toBe(false);
  });
});

describe("venue phone check", () => {
  it("accepts pasted forms and dots, refuses a cut-off 254 number", () => {
    for (const ok of ["0712 000 000", "0712.000.000", "0712 000 000", "+254 712 000 000", "‪+254 712 000 000‬", "0712\t000\t000", "‎0712 000 000", "0712​000000"]) {
      expect(looksLikePhone(ok), ok).toBe(true);
    }
    expect(looksLikePhone("254712345")).toBe(false);
    expect(looksLikePhone("07x2 345 678")).toBe(false);
  });
  it("sends the plain number to the API", () => {
    expect(phoneForApi("0712.000.000")).toBe("+254712000000");
    expect(phoneForApi(" hello ")).toBe("hello");
  });
});

// pwfix36 (p13n5): out and straight back in is not "too many tries".
describe("asking for a sign-in code again", () => {
  const limited = (seconds: number) => new ApiCallError(429, "rate_limited", "Slow down.", seconds);
  it("a first wait of 30 seconds or less uses the new words", () => {
    expect(signInErrorText(limited(30))).toBe("You can ask for a new code in 30 seconds.");
    expect(signInErrorText(limited(12))).toBe("You can ask for a new code in 12 seconds.");
    expect(signInErrorText(limited(1))).toBe("You can ask for a new code in 1 second.");
  });
  it("a longer wait keeps the old words", () => {
    expect(signInErrorText(limited(3600))).toBe("Too many tries. Try again in 60 minutes.");
  });
});

import { describe, expect, it } from "vitest";
import { formatDay, formatDeadline, formatMoney, formatPlanDate, formatRange, formatTime, formatWhen, humanise, looksLikePhone, maskPhone, people, phoneForApi, planTitle } from "../_lib/format";

// Nairobi is UTC+3 all year. 16:30Z is 7:30pm there.
describe("times in Nairobi", () => {
  it("writes times the brand way", () => {
    expect(formatTime("2026-12-01T16:30:00Z")).toBe("7:30pm");
    expect(formatTime("2026-12-01T19:00:00Z")).toBe("10pm");
    expect(formatTime("2026-12-01T21:00:00Z")).toBe("12am");
    expect(formatTime("2026-12-01T09:00:00Z")).toBe("12pm");
  });
  it("shares the am/pm when both ends have it", () => {
    expect(formatRange("2026-12-01T16:30:00Z", "2026-12-01T19:00:00Z")).toBe("7:30 – 10pm");
    expect(formatRange("2026-12-01T17:00:00Z", "2026-12-01T23:00:00Z")).toBe("8pm – 2am");
  });
  it("names the day in the city's time, not the server's", () => {
    expect(formatDay("2026-12-04T22:30:00Z")).toBe("Sat 5 Dec"); // 1:30am Saturday in Nairobi
    expect(formatPlanDate("2026-12-05")).toBe("Sat 5 Dec");
  });
  it("puts day and window together, or says it is open", () => {
    expect(formatWhen("2026-12-01", { start: "2026-12-01T16:30:00Z", end: "2026-12-01T19:00:00Z" })).toBe("Tue 1 Dec · 7:30 – 10pm");
    expect(formatWhen("2026-12-01", null)).toBe("Tue 1 Dec");
    expect(formatWhen(null, null)).toBe("Date to be agreed");
    expect(formatWhen(null, { start: "2026-12-04T18:00:00Z", end: "2026-12-04T18:00:00Z" })).toBe("Fri 4 Dec · 9pm");
  });
  it("says today, tomorrow or the date for a deadline", () => {
    const now = Date.parse("2026-12-01T06:00:00Z"); // 9am Tuesday in Nairobi
    expect(formatDeadline("2026-12-01T15:00:00Z", now)).toBe("6pm");
    expect(formatDeadline("2026-12-02T15:00:00Z", now)).toBe("tomorrow 6pm");
    expect(formatDeadline("2026-12-05T15:00:00Z", now)).toBe("Sat 5 Dec 6pm");
  });
});

describe("words and money", () => {
  it("shows whole shillings", () => {
    expect(formatMoney(240000)).toBe("KSh 2,400");
    expect(formatMoney(150050, "KES")).toBe("KSh 1,501");
    expect(formatMoney(null)).toBeNull();
    expect(formatMoney(1000, "USD")).toBe("USD 10");
  });
  it("names a Plan by its title or occasion", () => {
    expect(planTitle("  ", "night_out")).toBe("Night out");
    expect(planTitle("Friday dinner", "dinner")).toBe("Friday dinner");
    expect(planTitle(null, "something_new")).toBe("Something new");
    expect(humanise("street_food")).toBe("Street food");
    expect(people(1)).toBe("1 person");
    expect(people(5)).toBe("5 people");
  });
});

describe("phone numbers", () => {
  it("accepts what the API accepts", () => {
    expect(looksLikePhone("0712 345 678")).toBe(true);
    expect(looksLikePhone("+254 000 100 001")).toBe(true);
    expect(looksLikePhone("12345")).toBe(false);
    expect(looksLikePhone("07x2 345 678")).toBe(false);
  });
  it("accepts pasted forms and dots, refuses a cut-off 254 number", () => {
    for (const ok of ["0712.000.000", "0712 000 000", "+254 712 000 000", "‪+254 712 000 000‬", "0712\t000\t000", "‎0712 000 000", "0712​000000", "０７１２００００００"]) {
      expect(looksLikePhone(ok), ok).toBe(true);
    }
    expect(looksLikePhone("254712345")).toBe(false);
    expect(looksLikePhone("0712000000\t0712000000")).toBe(false);
  });
  it("sends the plain number to the API", () => {
    expect(phoneForApi("0712.000.000")).toBe("+254712000000");
    expect(phoneForApi("‪+254 712 000 000‬")).toBe("+254712000000");
    expect(phoneForApi(" hello ")).toBe("hello");
  });
  it("never shows more than the last three digits", () => {
    expect(maskPhone("+254 000 100 178")).toBe("•••• 178");
    expect(maskPhone("0712345678")).not.toContain("0712");
  });
});

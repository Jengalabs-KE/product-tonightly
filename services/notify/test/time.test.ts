import { describe, expect, it } from "vitest";
import { addDays, clockLabel, dayLabel, inQuiet, isoWeek, localParts, parseHhmm, parseQuietRange, quietEnd, startOfLocalDay, zoned } from "../src/time";

const TZ = "Africa/Nairobi";

describe("local time", () => {
  it("Nairobi is UTC+3 all year", () => {
    expect(zoned("2027-02-05", "20:00", TZ).toISOString()).toBe("2027-02-05T17:00:00.000Z");
    expect(zoned("2027-07-05", "00:00", TZ).toISOString()).toBe("2027-07-04T21:00:00.000Z");
  });
  it("reads the local date, hour and weekday", () => {
    const p = localParts(new Date("2027-02-05T21:30:00Z"), TZ); // 00:30 Saturday in Nairobi
    expect(p).toMatchObject({ date: "2027-02-06", hour: 0, minute: 30, weekday: 5, minuteOfDay: 30 });
  });
  it("works in a zone with daylight saving", () => {
    // London on the spring-forward day: 01:30 does not exist, 03:00 does.
    expect(localParts(zoned("2027-03-28", "03:00", "Europe/London"), "Europe/London").hour).toBe(3);
    expect(zoned("2027-06-01", "12:00", "Europe/London").toISOString()).toBe("2027-06-01T11:00:00.000Z");
  });
  it("adds days across months and years", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
  it("start of the local day", () => {
    expect(startOfLocalDay(new Date("2027-02-05T22:00:00Z"), TZ).toISOString()).toBe("2027-02-05T21:00:00.000Z");
  });
  it("ISO weeks start on Monday, in the city's time", () => {
    expect(isoWeek(zoned("2027-02-04", "16:00", TZ), TZ)).toBe("2027-W05");
    expect(isoWeek(zoned("2027-02-07", "23:59", TZ), TZ)).toBe("2027-W05");
    expect(isoWeek(zoned("2027-02-08", "00:00", TZ), TZ)).toBe("2027-W06");
    expect(isoWeek(zoned("2027-01-01", "12:00", TZ), TZ)).toBe("2026-W53");
  });
  it("parses times", () => {
    expect(parseHhmm("09:00")).toBe(540);
    expect(() => parseHhmm("24:00")).toThrow();
    expect(() => parseHhmm("9am")).toThrow();
  });
});

describe("quiet spans", () => {
  const city = { from: 23 * 60, to: 9 * 60 };
  it("reads B08's int4range of minutes", () => {
    expect(parseQuietRange("[1380,1860)")).toEqual({ from: 1380, to: 420 });
    expect(parseQuietRange("[600,1440)")).toEqual({ from: 600, to: 0 });
    expect(parseQuietRange("[0,1440)")).toEqual({ from: 0, to: 1440 });
    expect(parseQuietRange("empty")).toBeNull();
    expect(parseQuietRange(null)).toBeNull();
  });
  it("a span that wraps midnight", () => {
    expect(inQuiet(zoned("2027-02-05", "23:00", TZ), TZ, [city])).toBe(true);
    expect(inQuiet(zoned("2027-02-05", "08:59", TZ), TZ, [city])).toBe(true);
    expect(inQuiet(zoned("2027-02-05", "09:00", TZ), TZ, [city])).toBe(false);
    expect(inQuiet(zoned("2027-02-05", "22:59", TZ), TZ, [city])).toBe(false);
  });
  it("[600,1440) is quiet from 10:00 to midnight", () => {
    const s = parseQuietRange("[600,1440)")!;
    expect(inQuiet(zoned("2027-02-05", "23:59", TZ), TZ, [s])).toBe(true);
    expect(inQuiet(zoned("2027-02-05", "00:01", TZ), TZ, [s])).toBe(false);
  });
  it("the end of quiet hours, chained across spans", () => {
    expect(quietEnd(zoned("2027-02-05", "23:30", TZ), TZ, [city])!.toISOString()).toBe(zoned("2027-02-06", "09:00", TZ).toISOString());
    expect(quietEnd(zoned("2027-02-06", "02:00", TZ), TZ, [city, { from: 480, to: 600 }])!.toISOString()).toBe(zoned("2027-02-06", "10:00", TZ).toISOString());
    expect(quietEnd(zoned("2027-02-06", "12:00", TZ), TZ, [city])!.toISOString()).toBe(zoned("2027-02-06", "12:00", TZ).toISOString());
    expect(quietEnd(zoned("2027-02-06", "12:00", TZ), TZ, [{ from: 0, to: 1440 }])).toBeNull();
  });
});

describe("words for times (brand: digits, sentence case)", () => {
  const now = zoned("2027-02-05", "14:00", TZ); // Friday
  it("clock", () => {
    expect(clockLabel(zoned("2027-02-05", "20:00", TZ), TZ)).toBe("8pm");
    expect(clockLabel(zoned("2027-02-05", "19:30", TZ), TZ)).toBe("7:30pm");
    expect(clockLabel(zoned("2027-02-05", "00:15", TZ), TZ)).toBe("12:15am");
    expect(clockLabel(zoned("2027-02-05", "12:00", TZ), TZ)).toBe("12pm");
  });
  it("day", () => {
    expect(dayLabel(zoned("2027-02-05", "20:00", TZ), now, TZ)).toBe("tonight");
    expect(dayLabel(zoned("2027-02-05", "15:00", TZ), now, TZ)).toBe("today");
    expect(dayLabel(zoned("2027-02-06", "20:00", TZ), now, TZ)).toBe("tomorrow");
    expect(dayLabel(zoned("2027-02-08", "20:00", TZ), now, TZ)).toBe("Monday");
    expect(dayLabel(zoned("2027-02-20", "20:00", TZ), now, TZ)).toBe("Sat 20 Feb");
  });
});

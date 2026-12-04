import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import {
  DAY_PARTS,
  EXPLORE_TIME_DEFAULTS,
  EXPLORE_WINDOWS,
  applyExploreRules,
  cityIso,
  dayPartsBetween,
  exploreMixBreaks,
  resolveExploreWindow,
  withExploreDefaults,
  type CityCalendar,
  type DayPart,
  type ExploreCandidate,
  type ExploreCard,
  type ExploreRequest,
  type ExploreRuleOptions,
  type ExploreWindowName,
} from "../src/explore.js";

// Fixed clock, 2026, Africa/Nairobi (UTC+3, no clock changes). 5 Dec 2026 is a Saturday.
const NAIROBI: CityCalendar = { timeZone: "Africa/Nairobi", holidays: [] };
const LONDON: CityCalendar = { timeZone: "Europe/London", holidays: [] };
/** A Nairobi wall-clock time as an instant: eat("2026-12-01T10:00"). */
const eat = (t: string) => new Date(`${t}:00+03:00`);
const TUE_1000 = eat("2026-12-01T10:00");
const FRI_1630 = eat("2026-12-04T16:30");
const SAT_1200 = eat("2026-12-05T12:00");
const SAT_2330 = eat("2026-12-05T23:30");
const SUN_0100 = eat("2026-12-06T01:00");
const SUN_0800 = eat("2026-12-06T08:00");
/** A made-up holiday for the tests, not a claim about any calendar. */
const MONDAY_HOLIDAY = "2026-12-07";

const iso = (d: Date, tz = "Africa/Nairobi") => cityIso(d, tz);
const open = (from: string, to: string) => ({ start: eat(from), end: eat(to) });

function place(id: string, score: number, over: Partial<ExploreCandidate> = {}): ExploreCandidate {
  return { kind: "place", id, score, category: "food", ...over };
}
function event(id: string, score: number, startsAt: string, endsAt?: string, over: Partial<ExploreCandidate> = {}): ExploreCandidate {
  return { kind: "event", id, score, category: "music", startsAt: eat(startsAt), endsAt: endsAt ? eat(endsAt) : null, ...over };
}
function activity(id: string, score: number, dayParts: DayPart[], over: Partial<ExploreCandidate> = {}): ExploreCandidate {
  return { kind: "activity", id, score, category: "culture", dayParts, ...over };
}
function explore(
  candidates: ExploreCandidate[],
  request: ExploreRequest,
  at: Date,
  city: CityCalendar = NAIROBI,
  options?: ExploreRuleOptions,
) {
  return applyExploreRules(candidates, request, resolveExploreWindow(request, at, city), options);
}
const ids = (cards: ExploreCard[]) => cards.map((c) => c.id);
const total = (leftOut: Record<string, number>) => Object.values(leftOut).reduce((s, n) => s + n, 0);

describe("the one request", () => {
  it("fills in every default", () => {
    expect(withExploreDefaults({})).toEqual({
      window: "now", where: "city", kinds: ["place", "event", "activity"], for: "me", limit: 20, source: "explore",
    });
    expect(withExploreDefaults({ source: "tilly" }).limit).toBe(8);
    expect(withExploreDefaults({ source: "tilly", limit: 12 }).limit).toBe(12);
    expect(withExploreDefaults({ limit: 500 }).limit).toBe(40);
    expect(withExploreDefaults({ limit: 0 }).limit).toBe(20);
  });

  it("holds every hour and minute of the spec as a setting with its default", () => {
    const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const s = EXPLORE_TIME_DEFAULTS;
    expect(Object.fromEntries(DAY_PARTS.map((p) => [p, `${hm(s.dayParts[p].from)} to ${hm(s.dayParts[p].to)}`]))).toEqual({
      morning: "06:00 to 12:00",
      afternoon: "12:00 to 17:00",
      sundowner: "17:00 to 19:00",
      evening: "19:00 to 23:00",
      late: "23:00 to 05:00",
    });
    expect([hm(s.cityDayStartMinute), hm(s.daytimeStartMinute), hm(s.daytimeEndMinute)]).toEqual(["05:00", "06:00", "17:00"]);
    expect([hm(s.weekendStartMinute), hm(s.weekendEndMinute), s.weekendStartDaysBefore, s.weekendDays]).toEqual(["17:00", "24:00", 1, [6, 0]]);
    expect([s.nowLookAheadMinutes, s.nowTravelMinutes, s.eventDefaultMinutes, s.eventEndedAfterMinutes]).toEqual([120, 45, 180, 360]);
    expect([s.eventMinOverlapMinutes, s.placeMinOverlapMinutes]).toEqual([30, 60]);
  });
});

describe("Tuesday 10:00", () => {
  it("today is 10:00 to 17:00", () => {
    const w = resolveExploreWindow({ window: "today" }, TUE_1000, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-01T10:00:00+03:00", "2026-12-01T17:00:00+03:00"]);
    expect(w.label).toBe("Today, Tue 1 Dec, 10:00 to 17:00");
    expect(w.dayParts).toEqual(["morning", "afternoon"]);
    expect(w.cityDate).toBe("2026-12-01");
    expect(w.timeZone).toBe("Africa/Nairobi");
    expect(w.dayOver).toBeUndefined();
  });

  it("tonight is Tuesday 17:00 to Wednesday 05:00", () => {
    const w = resolveExploreWindow({ window: "tonight" }, TUE_1000, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-01T17:00:00+03:00", "2026-12-02T05:00:00+03:00"]);
    expect(w.label).toBe("Tonight, Tue 1 Dec, 17:00 to 05:00");
    expect(w.dayParts).toEqual(["sundowner", "evening", "late"]);
  });

  it("today returns the museum, not the nightclub and not the 21:00 event", () => {
    const out = explore(
      [
        place("club", 0.9, { category: "nightlife", openSpans: [open("2026-12-01T22:00", "2026-12-02T04:00")] }),
        event("gig", 0.8, "2026-12-01T21:00"),
        activity("museum", 0.5, ["morning", "afternoon"]),
      ],
      { window: "today" },
      TUE_1000,
    );
    expect(ids(out.cards)).toEqual(["museum"]);
    expect(out.leftOut).toEqual({ hours: 2 });
  });

  it("the default window is now: open or on now, or starting within 2 hours", () => {
    const w = resolveExploreWindow({}, TUE_1000, NAIROBI);
    expect(w.name).toBe("now");
    expect(w.label).toBe("Now, Tue 1 Dec, 10:00 to 12:00");
    const out = explore(
      [
        place("closing-soon", 0.9, { openSpans: [open("2026-12-01T07:00", "2026-12-01T10:10")] }),
        place("opens-at-noon", 0.8, { openSpans: [open("2026-12-01T12:00", "2026-12-01T22:00")] }),
        event("starts-1130", 0.7, "2026-12-01T11:30"),
        event("starts-1230", 0.6, "2026-12-01T12:30"),
        activity("morning-walk", 0.5, ["morning"]),
        activity("night-tour", 0.4, ["late"]),
      ],
      {},
      TUE_1000,
    );
    expect(ids(out.cards)).toEqual(["closing-soon", "starts-1130", "morning-walk"]);
    expect(out.leftOut).toEqual({ hours: 3 });
  });
});

describe("Friday 16:30", () => {
  it("today is 16:30 to 17:00", () => {
    const w = resolveExploreWindow({ window: "today" }, FRI_1630, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-04T16:30:00+03:00", "2026-12-04T17:00:00+03:00"]);
    expect(w.dayParts).toEqual(["afternoon"]);
  });

  it("a place open through the last half hour of today still shows", () => {
    const out = explore(
      [
        place("cafe", 0.9, { openSpans: [open("2026-12-04T07:00", "2026-12-04T16:45")] }),
        place("bar", 0.5, { openSpans: [open("2026-12-04T12:00", "2026-12-04T23:30")] }),
      ],
      { window: "today" },
      FRI_1630,
    );
    expect(ids(out.cards)).toEqual(["bar"]);
    expect(out.leftOut).toEqual({ hours: 1 });
  });

  it("tonight starts at 17:00 and leaves out a place that closes at 16:45", () => {
    const request: ExploreRequest = { window: "tonight" };
    const w = resolveExploreWindow(request, FRI_1630, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-04T17:00:00+03:00", "2026-12-05T05:00:00+03:00"]);
    const out = applyExploreRules(
      [
        place("cafe", 0.9, { openSpans: [open("2026-12-04T07:00", "2026-12-04T16:45")] }),
        place("bar", 0.5, { openSpans: [open("2026-12-04T12:00", "2026-12-04T23:30")] }),
        place("hours-unknown", 0.4),
      ],
      request,
      w,
    );
    expect(ids(out.cards)).toEqual(["bar", "hours-unknown"]);
    expect(out.leftOut).toEqual({ hours: 1 });
  });

  it("weekend is Friday 17:00 to Sunday 24:00", () => {
    const w = resolveExploreWindow({ window: "weekend" }, FRI_1630, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-04T17:00:00+03:00", "2026-12-07T00:00:00+03:00"]);
    expect(w.label).toBe("This weekend, Fri 4 Dec 17:00 to Sun 6 Dec 24:00");
    expect(w.dayParts).toEqual([...DAY_PARTS]);
    expect(w.cityDate).toBe("2026-12-04");
  });

  it("weekend asked on a Tuesday is the coming one; asked just after Sunday 24:00 it is the next one", () => {
    const tue = resolveExploreWindow({ window: "weekend" }, TUE_1000, NAIROBI);
    expect([iso(tue.start), iso(tue.end)]).toEqual(["2026-12-04T17:00:00+03:00", "2026-12-07T00:00:00+03:00"]);
    const mon = resolveExploreWindow({ window: "weekend" }, eat("2026-12-07T00:00"), NAIROBI);
    expect([iso(mon.start), iso(mon.end)]).toEqual(["2026-12-11T17:00:00+03:00", "2026-12-14T00:00:00+03:00"]);
  });
});

describe("Saturday 23:30", () => {
  it("tonight is the night in progress, 23:30 to Sunday 05:00", () => {
    const w = resolveExploreWindow({ window: "tonight" }, SAT_2330, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-05T23:30:00+03:00", "2026-12-06T05:00:00+03:00"]);
    expect(w.label).toBe("Tonight, Sat 5 Dec, 23:30 to 05:00");
    expect(w.dayParts).toEqual(["late"]);
  });

  it("today gives dayOver with the offers Tonight and Tomorrow, and no window of cards", () => {
    const request: ExploreRequest = { window: "today" };
    const w = resolveExploreWindow(request, SAT_2330, NAIROBI);
    expect(w.dayOver).toBe(true);
    expect(w.offers).toEqual(["tonight", "tomorrow"]);
    expect(w.spans).toEqual([]);
    expect(w.dayParts).toEqual([]);
    expect(w.label).toBe("Today's daytime is over");
    expect(applyExploreRules([place("bar", 0.9), activity("museum", 0.5, ["afternoon"])], request, w)).toEqual({ cards: [], leftOut: {} });
    // 17:00 itself is already over; one minute before is not.
    expect(resolveExploreWindow(request, eat("2026-12-05T17:00"), NAIROBI).dayOver).toBe(true);
    expect(resolveExploreWindow(request, eat("2026-12-05T16:59"), NAIROBI).dayOver).toBeUndefined();
  });

  it("weekend is from now to Sunday 24:00", () => {
    const w = resolveExploreWindow({ window: "weekend" }, SAT_2330, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-05T23:30:00+03:00", "2026-12-07T00:00:00+03:00"]);
    expect(w.label).toBe("This weekend, Sat 5 Dec 23:30 to Sun 6 Dec 24:00");
  });

  it("now runs over midnight", () => {
    const out = explore(
      [
        place("open-till-2350", 0.9, { openSpans: [open("2026-12-05T12:00", "2026-12-05T23:50")] }),
        event("starts-0100", 0.8, "2026-12-06T01:00"),
        event("starts-0200", 0.7, "2026-12-06T02:00"),
      ],
      { window: "now" },
      SAT_2330,
    );
    expect(ids(out.cards)).toEqual(["open-till-2350", "starts-0100"]);
    expect(out.leftOut).toEqual({ hours: 1 });
  });
});

describe("city day starts at 05:00", () => {
  it("Sunday 01:00 still belongs to Saturday night, and the label says so", () => {
    const w = resolveExploreWindow({ window: "tonight" }, SUN_0100, NAIROBI);
    expect(w.cityDate).toBe("2026-12-05");
    expect(w.label).toBe("Tonight, Sat 5 Dec, 01:00 to 05:00");
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-06T01:00:00+03:00", "2026-12-06T05:00:00+03:00"]);
    expect(resolveExploreWindow({ window: "now" }, SUN_0100, NAIROBI).label).toBe("Now, Sat 5 Dec, 01:00 to 03:00");
  });

  it("at Sunday 01:00 Saturday's daytime is over and tomorrow is Sunday", () => {
    expect(resolveExploreWindow({ window: "today" }, SUN_0100, NAIROBI).dayOver).toBe(true);
    const tomorrow = resolveExploreWindow({ window: "tomorrow" }, SUN_0100, NAIROBI);
    expect(tomorrow.cityDate).toBe("2026-12-06");
    expect(tomorrow.label).toBe("Tomorrow, Sun 6 Dec, 06:00 to 05:00");
  });

  it("at 05:00 the new day has started", () => {
    const five = eat("2026-12-06T05:00");
    const today = resolveExploreWindow({ window: "today" }, five, NAIROBI);
    expect(today.cityDate).toBe("2026-12-06");
    expect([iso(today.start), iso(today.end)]).toEqual(["2026-12-06T05:00:00+03:00", "2026-12-06T17:00:00+03:00"]);
    expect(today.dayParts).toEqual(["morning", "afternoon"]);
    const tonight = resolveExploreWindow({ window: "tonight" }, five, NAIROBI);
    expect([iso(tonight.start), iso(tonight.end)]).toEqual(["2026-12-06T17:00:00+03:00", "2026-12-07T05:00:00+03:00"]);
  });

  it("Sunday 08:00 today returns day things only", () => {
    const out = explore(
      [
        place("club", 0.9, { category: "nightlife", openSpans: [open("2026-12-06T22:00", "2026-12-07T04:00")] }),
        event("night-gig", 0.8, "2026-12-06T21:00"),
        event("matinee", 0.7, "2026-12-06T14:00", "2026-12-06T16:00"),
        place("brunch", 0.6, { openSpans: [open("2026-12-06T09:00", "2026-12-06T15:00")] }),
        activity("forest-walk", 0.5, ["morning"]),
      ],
      { window: "today" },
      SUN_0800,
    );
    expect(ids(out.cards)).toEqual(["matinee", "brunch", "forest-walk"]);
    expect(out.cards.map((c) => c.kind)).toEqual(["event", "place", "activity"]);
    expect(out.leftOut).toEqual({ hours: 2 });
  });
});

describe("holiday rule", () => {
  it("a Monday holiday makes the weekend end Monday 24:00", () => {
    const w = resolveExploreWindow({ window: "weekend" }, SUN_0800, { ...NAIROBI, holidays: [MONDAY_HOLIDAY] });
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-06T08:00:00+03:00", "2026-12-08T00:00:00+03:00"]);
    expect(w.label).toBe("This weekend, Sun 6 Dec 08:00 to Mon 7 Dec 24:00");
  });

  it("with no holiday it ends Sunday 24:00", () => {
    const w = resolveExploreWindow({ window: "weekend" }, SUN_0800, NAIROBI);
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-06T08:00:00+03:00", "2026-12-07T00:00:00+03:00"]);
  });

  it("a Friday holiday makes the weekend start Thursday 17:00", () => {
    const w = resolveExploreWindow({ window: "weekend" }, TUE_1000, { ...NAIROBI, holidays: ["2026-12-04"] });
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-03T17:00:00+03:00", "2026-12-07T00:00:00+03:00"]);
    expect(w.label).toBe("This weekend, Thu 3 Dec 17:00 to Sun 6 Dec 24:00");
  });

  it("on the holiday Monday itself the weekend is still on", () => {
    const w = resolveExploreWindow({ window: "weekend" }, eat("2026-12-07T10:00"), { ...NAIROBI, holidays: [MONDAY_HOLIDAY] });
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-07T10:00:00+03:00", "2026-12-08T00:00:00+03:00"]);
  });

  it("a holiday in the middle of the week is not a weekend and does not join one", () => {
    const w = resolveExploreWindow({ window: "weekend" }, TUE_1000, { ...NAIROBI, holidays: ["2026-12-02"] });
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-04T17:00:00+03:00", "2026-12-07T00:00:00+03:00"]);
    const onIt = resolveExploreWindow({ window: "weekend" }, eat("2026-12-02T10:00"), { ...NAIROBI, holidays: ["2026-12-02"] });
    expect(iso(onIt.start)).toBe("2026-12-04T17:00:00+03:00");
  });

  it("the weekend days are a city setting: Friday and Saturday needs no release", () => {
    const w = resolveExploreWindow({ window: "weekend" }, TUE_1000, { ...NAIROBI, weekendDays: [5, 6] });
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-03T17:00:00+03:00", "2026-12-06T00:00:00+03:00"]);
    expect(w.label).toBe("This weekend, Thu 3 Dec 17:00 to Sat 5 Dec 24:00");
  });
});

describe("tomorrow and picked day", () => {
  const spansOf = (name: ExploreWindowName, at: Date, date?: string) =>
    resolveExploreWindow({ window: name, date }, at, NAIROBI).spans.map((x) => [x.name, iso(x.start), iso(x.end)]);

  it("tomorrow gives the day 06:00 to 17:00 and the night 17:00 to 05:00", () => {
    expect(spansOf("tomorrow", TUE_1000)).toEqual([
      ["day", "2026-12-02T06:00:00+03:00", "2026-12-02T17:00:00+03:00"],
      ["night", "2026-12-02T17:00:00+03:00", "2026-12-03T05:00:00+03:00"],
    ]);
    const w = resolveExploreWindow({ window: "tomorrow" }, TUE_1000, NAIROBI);
    expect(w.label).toBe("Tomorrow, Wed 2 Dec, 06:00 to 05:00");
    expect([iso(w.start), iso(w.end)]).toEqual(["2026-12-02T06:00:00+03:00", "2026-12-03T05:00:00+03:00"]);
    expect(w.dayParts).toEqual([...DAY_PARTS]);
  });

  it("a picked day gives the same two spans", () => {
    expect(spansOf("day", TUE_1000, "2026-12-06")).toEqual([
      ["day", "2026-12-06T06:00:00+03:00", "2026-12-06T17:00:00+03:00"],
      ["night", "2026-12-06T17:00:00+03:00", "2026-12-07T05:00:00+03:00"],
    ]);
    const w = resolveExploreWindow({ window: "day", date: "2026-12-06" }, TUE_1000, NAIROBI);
    expect(w.label).toBe("Sun 6 Dec, 06:00 to 05:00");
    expect(w.cityDate).toBe("2026-12-06");
  });

  it("a place open across 17:00 fits a day of two spans as one stretch", () => {
    const out = explore(
      [place("tea-room", 0.5, { openSpans: [open("2026-12-02T16:30", "2026-12-02T17:30")] })],
      { window: "tomorrow" },
      TUE_1000,
    );
    expect(ids(out.cards)).toEqual(["tea-room"]);
  });

  it("a picked day under way starts now; a picked day that is over has no spans", () => {
    expect(spansOf("day", SAT_2330, "2026-12-05")).toEqual([["night", "2026-12-05T23:30:00+03:00", "2026-12-06T05:00:00+03:00"]]);
    expect(spansOf("day", SAT_1200, "2026-12-05")).toEqual([
      ["day", "2026-12-05T12:00:00+03:00", "2026-12-05T17:00:00+03:00"],
      ["night", "2026-12-05T17:00:00+03:00", "2026-12-06T05:00:00+03:00"],
    ]);
    const request: ExploreRequest = { window: "day", date: "2026-11-28" };
    const past = resolveExploreWindow(request, SAT_1200, NAIROBI);
    expect(past.spans).toEqual([]);
    expect(past.label).toBe("Sat 28 Nov, over");
    expect(applyExploreRules([place("bar", 0.9)], request, past)).toEqual({ cards: [], leftOut: {} });
  });

  it("refuses a picked day with no real date", () => {
    expect(() => resolveExploreWindow({ window: "day" }, TUE_1000, NAIROBI)).toThrow(RangeError);
    expect(() => resolveExploreWindow({ window: "day", date: "2026-02-30" }, TUE_1000, NAIROBI)).toThrow(RangeError);
    expect(() => resolveExploreWindow({ window: "day", date: "6 Dec" }, TUE_1000, NAIROBI)).toThrow(RangeError);
    expect(() => resolveExploreWindow({ window: "today" }, new Date(NaN), NAIROBI)).toThrow(RangeError);
    expect(() => resolveExploreWindow({ window: "today" }, TUE_1000, { timeZone: "Mars/Olympus", holidays: [] })).toThrow(RangeError);
  });
});

describe("city time", () => {
  const candidates = [
    event("gig", 0.8, "2026-12-05T21:00"),
    { kind: "event", id: "text-time", score: 0.7, startsAt: "2026-12-05T19:00:00+03:00", endsAt: "2026-12-05T18:30:00Z" } as ExploreCandidate,
    place("bar", 0.6, { openSpans: [{ start: "2026-12-05T14:00:00Z", end: "2026-12-05T21:00:00Z" }] }),
    activity("museum", 0.5, ["morning", "afternoon"]),
  ];
  const picture = () =>
    EXPLORE_WINDOWS.map((name) => {
      const request: ExploreRequest = { window: name, date: name === "day" ? "2026-12-06" : undefined };
      return [SAT_1200, SAT_2330, SUN_0100].map((at) => {
        const w = resolveExploreWindow(request, at, { ...NAIROBI, holidays: [MONDAY_HOLIDAY] });
        return { ...w, start: iso(w.start), end: iso(w.end), out: applyExploreRules(candidates, request, w) };
      });
    });

  it("the same instants give the same windows whatever the process time zone is", () => {
    const before = process.env.TZ;
    const pictures: string[] = [];
    const machineOffsets: number[] = [];
    try {
      for (const tz of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
        process.env.TZ = tz;
        machineOffsets.push(new Date(2026, 11, 5, 12).getTimezoneOffset());
        pictures.push(JSON.stringify(picture()));
      }
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
    // The switch really moved the machine's clock: three zones, three offsets.
    expect(new Set(machineOffsets).size).toBe(3);
    expect(new Set(pictures).size).toBe(1);
    const tonight = picture()[2]![0]!;
    expect([tonight.start, tonight.end]).toEqual(["2026-12-05T17:00:00+03:00", "2026-12-06T05:00:00+03:00"]);
    expect(ids(tonight.out.cards)).toEqual(["gig", "text-time", "bar"]);
  });

  it("a time with no offset is never read in the machine's zone", () => {
    const out = explore(
      [{ kind: "event", id: "no-offset", score: 0.9, startsAt: "2026-12-05T21:00:00" }, event("gig", 0.8, "2026-12-05T21:00")],
      { window: "tonight" },
      SAT_1200,
    );
    expect(ids(out.cards)).toEqual(["gig"]);
    expect(out.leftOut).toEqual({ hours: 1 });
  });

  it("a visitor in London looking at Nairobi sees Nairobi times", () => {
    const nairobi = resolveExploreWindow({ window: "tonight" }, SAT_2330, NAIROBI);
    const london = resolveExploreWindow({ window: "tonight" }, SAT_2330, LONDON);
    expect(iso(nairobi.end)).toBe("2026-12-06T05:00:00+03:00");
    expect([iso(london.start, "Europe/London"), iso(london.end, "Europe/London")]).toEqual(["2026-12-05T20:30:00+00:00", "2026-12-06T05:00:00+00:00"]);
  });

  it("London, the weekend the clocks go forward: the windows keep their local hours", () => {
    const at = new Date("2026-03-28T20:00:00Z"); // Saturday 20:00 in London; the clocks change at 01:00 on Sunday
    const l = (d: Date) => iso(d, "Europe/London");
    const tonight = resolveExploreWindow({ window: "tonight" }, at, LONDON);
    expect([l(tonight.start), l(tonight.end)]).toEqual(["2026-03-28T20:00:00+00:00", "2026-03-29T05:00:00+01:00"]);
    expect(tonight.end.getTime() - tonight.start.getTime()).toBe(8 * 3600_000);
    const tomorrow = resolveExploreWindow({ window: "tomorrow" }, at, LONDON);
    expect(tomorrow.spans.map((x) => [l(x.start), l(x.end)])).toEqual([
      ["2026-03-29T06:00:00+01:00", "2026-03-29T17:00:00+01:00"],
      ["2026-03-29T17:00:00+01:00", "2026-03-30T05:00:00+01:00"],
    ]);
    const weekend = resolveExploreWindow({ window: "weekend" }, at, LONDON);
    expect(l(weekend.end)).toBe("2026-03-30T00:00:00+01:00");
    expect(weekend.label).toBe("This weekend, Sat 28 Mar 20:00 to Sun 29 Mar 24:00");
    // Friday, the day before: the weekend still starts at 17:00 local.
    expect(l(resolveExploreWindow({ window: "weekend" }, new Date("2026-03-27T09:00:00Z"), LONDON).start)).toBe("2026-03-27T17:00:00+00:00");
  });

  it("London, the weekend the clocks go back: the night is an hour longer, still 17:00 to 05:00", () => {
    const at = new Date("2026-10-24T11:00:00Z"); // Saturday 12:00 in London
    const l = (d: Date) => iso(d, "Europe/London");
    const tonight = resolveExploreWindow({ window: "tonight" }, at, LONDON);
    expect([l(tonight.start), l(tonight.end)]).toEqual(["2026-10-24T17:00:00+01:00", "2026-10-25T05:00:00+00:00"]);
    expect(tonight.end.getTime() - tonight.start.getTime()).toBe(13 * 3600_000);
    // 03:00 to 07:00 GMT on the Sunday: late until 05:00, morning from 06:00, in the order of the day.
    expect(dayPartsBetween(new Date("2026-10-25T03:00:00Z"), new Date("2026-10-25T07:00:00Z"), LONDON, 30)).toEqual(["morning", "late"]);
    // Late on that night is 23:00 BST to 05:00 GMT: the repeated hour is part of it.
    expect(dayPartsBetween(new Date("2026-10-25T00:10:00Z"), new Date("2026-10-25T00:50:00Z"), LONDON, 30)).toEqual(["late"]);
  });
});

describe("day parts", () => {
  const parts = (from: string, to: string, min: number) => dayPartsBetween(eat(from), eat(to), NAIROBI, min);

  it("a 15:00 to 18:00 event is afternoon and sundowner", () => {
    expect(parts("2026-12-05T15:00", "2026-12-05T18:00", 30)).toEqual(["afternoon", "sundowner"]);
  });

  it("an overlap under the minimum does not count", () => {
    expect(parts("2026-12-05T16:45", "2026-12-05T19:00", 30)).toEqual(["sundowner"]);
    expect(parts("2026-12-05T16:30", "2026-12-05T19:29", 30)).toEqual(["afternoon", "sundowner"]);
    // The same place hours with the place minimum and with the event minimum.
    expect(parts("2026-12-05T11:30", "2026-12-05T18:00", 60)).toEqual(["afternoon", "sundowner"]);
    expect(parts("2026-12-05T11:30", "2026-12-05T18:00", 30)).toEqual(["morning", "afternoon", "sundowner"]);
  });

  it("05:00 to 06:00 only is shown as morning", () => {
    expect(parts("2026-12-05T05:00", "2026-12-05T06:00", 60)).toEqual(["morning"]);
    expect(parts("2026-12-05T05:00", "2026-12-05T06:00", 30)).toEqual(["morning"]);
    expect(parts("2026-12-05T05:30", "2026-12-05T06:30", 60)).toEqual(["morning"]);
    // The hour belongs to no day part: a club open until 05:30 is not a morning place.
    expect(parts("2026-12-04T22:00", "2026-12-05T05:30", 60)).toEqual(["evening", "late"]);
  });

  it("late runs over midnight and belongs to the day before", () => {
    expect(parts("2026-12-05T23:30", "2026-12-06T01:00", 30)).toEqual(["late"]);
    expect(parts("2026-12-06T04:00", "2026-12-06T07:00", 60)).toEqual(["morning", "late"]);
    expect(parts("2026-12-05T00:00", "2026-12-08T00:00", 60)).toEqual([...DAY_PARTS]);
  });

  it("a span shorter than the minimum takes the one day part it overlaps most", () => {
    expect(parts("2026-12-05T14:00", "2026-12-05T14:20", 30)).toEqual(["afternoon"]);
    expect(parts("2026-12-05T16:50", "2026-12-05T17:05", 30)).toEqual(["afternoon"]);
    expect(parts("2026-12-05T16:55", "2026-12-05T17:10", 30)).toEqual(["sundowner"]);
    expect(parts("2026-12-05T14:00", "2026-12-05T14:00", 30)).toEqual([]);
    expect(parts("2026-12-05T15:00", "2026-12-05T14:00", 30)).toEqual([]);
  });

  it("an event with no end is taken as 3 hours", () => {
    // 20:30 with no end runs to 23:30: half an hour of late, just the minimum. 20:29 falls short.
    const run = (start: string, asked: DayPart[]) =>
      ids(explore([event("e", 0.5, start)], { window: "tonight", dayParts: asked }, SAT_1200).cards);
    expect(run("2026-12-05T20:30", ["late"])).toEqual(["e"]);
    expect(run("2026-12-05T20:29", ["late"])).toEqual([]);
    expect(run("2026-12-05T20:29", ["evening"])).toEqual(["e"]);
    // An end that is not after the start is no end.
    const odd = event("odd", 0.5, "2026-12-05T20:30", "2026-12-05T20:30");
    expect(ids(explore([odd], { window: "tonight", dayParts: ["late"] }, SAT_1200).cards)).toEqual(["odd"]);
  });

  it("asked day parts narrow the window", () => {
    const request: ExploreRequest = { window: "tonight", dayParts: ["late"] };
    const w = resolveExploreWindow(request, SAT_1200, NAIROBI);
    expect(w.dayParts).toEqual(["late"]);
    const out = applyExploreRules(
      [
        place("sundowner-bar", 0.9, { openSpans: [open("2026-12-05T17:00", "2026-12-05T22:00")] }),
        place("club", 0.8, { category: "nightlife", openSpans: [open("2026-12-05T22:00", "2026-12-06T04:00")] }),
        activity("night-market", 0.7, ["evening"]),
        activity("stargazing", 0.6, ["late"]),
        event("dinner-show", 0.5, "2026-12-05T19:00", "2026-12-05T22:00"),
      ],
      request,
      w,
    );
    expect(ids(out.cards)).toEqual(["club", "stargazing"]);
    expect(out.leftOut).toEqual({ hours: 3 });
    // A day part outside the window leaves nothing.
    const none = explore([activity("stargazing", 0.6, ["late"])], { window: "today", dayParts: ["late"] }, SAT_1200);
    expect(none).toEqual({ cards: [], leftOut: { hours: 1 } });
  });
});

describe("cancelled and ended", () => {
  const gone = [
    event("cancelled", 0.99, "2026-12-05T20:00", "2026-12-05T23:00", { status: "cancelled" }),
    event("marked-ended", 0.98, "2026-12-05T20:00", "2026-12-05T23:00", { status: "ended" }),
    event("past-its-end", 0.97, "2026-12-05T10:00", "2026-12-05T11:30"),
    event("ends-this-minute", 0.96, "2026-12-05T10:00", "2026-12-05T12:00"),
    event("no-end-started-6h-ago", 0.95, "2026-12-05T06:00"),
    event("no-end-started-9h-ago", 0.94, "2026-12-05T03:00"),
    place("cancelled-place", 0.93, { status: "cancelled" }),
  ];
  const live = [
    event("no-end-started-5h59-ago", 0.5, "2026-12-05T06:01"),
    event("on-now", 0.4, "2026-12-05T11:00", "2026-12-05T23:59"),
    event("tomorrow-night", 0.3, "2026-12-06T20:00", "2026-12-06T23:00"),
    place("always-open", 0.2, { openSpans: [open("2026-12-01T00:00", "2026-12-20T00:00")] }),
  ];

  it.each(EXPLORE_WINDOWS)("are in no result and in no leftOut count: %s", (name) => {
    const request: ExploreRequest = { window: name, date: name === "day" ? "2026-12-05" : undefined, limit: 40 };
    const out = explore([...gone, ...live], request, SAT_1200);
    const goneIds = new Set(gone.map((c) => c.id));
    expect(out.cards.filter((c) => goneIds.has(c.id))).toEqual([]);
    // Every live row is either a card or counted; nothing else is counted.
    expect(out.cards.length + total(out.leftOut)).toBe(live.length);
    expect(ids(out.cards)).toContain("always-open");
  });

  it("an event not yet ended but outside the window is counted, not hidden", () => {
    const out = explore([...gone, ...live], { window: "now" }, SAT_1200);
    expect(ids(out.cards)).toEqual(["on-now", "always-open"]);
    expect(out.leftOut).toEqual({ hours: 2 });
  });
});

describe("hard limits", () => {
  const request: ExploreRequest = { window: "tonight", filters: { pricePerHeadMax: 3000, minAge: 18 } };

  it("remove and are counted, whatever the score", () => {
    const blocked = [
      place("over-budget", 0.99, { pricePerHead: 5000 }),
      event("over-21", 0.98, "2026-12-05T21:00", undefined, { ageLimit: 21 }),
      place("allergy", 0.97, { limitsHit: ["allergy"] }),
      place("diet", 0.96, { limitsHit: ["diet"] }),
      place("faith", 0.95, { limitsHit: ["faith"] }),
      place("age-in-db", 0.94, { limitsHit: ["age"] }),
      place("two-limits", 0.93, { limitsHit: ["diet", "allergy"] }),
      place("budget-and-allergy", 0.92, { pricePerHead: 9000, limitsHit: ["allergy"] }),
    ];
    const fine = [
      place("at-the-cap", 0.5, { pricePerHead: 3000 }),
      place("price-unknown", 0.4),
      event("over-18", 0.3, "2026-12-05T21:00", undefined, { ageLimit: 18 }),
      place("free", 0.2, { free: true, pricePerHead: null, limitsHit: [] }),
    ];
    const out = explore([...blocked, ...fine], request, SAT_1200);
    expect(ids(out.cards)).toEqual(["over-18", "at-the-cap", "price-unknown", "free"]);
    expect(out.leftOut).toEqual({ age: 2, allergy: 2, budget: 2, diet: 1, faith: 1 });
    // Each row is counted once.
    expect(total(out.leftOut)).toBe(blocked.length);
  });

  it("free only removes what is not known to be free", () => {
    const out = explore(
      [
        place("free", 0.5, { free: true }),
        place("zero", 0.4, { pricePerHead: 0 }),
        place("paid", 0.9, { pricePerHead: 100 }),
        place("price-unknown", 0.8),
      ],
      { window: "tonight", filters: { free: true } },
      SAT_1200,
    );
    expect(ids(out.cards)).toEqual(["free", "zero"]);
    expect(out.leftOut).toEqual({ budget: 2 });
  });

  it("a hard limit never lowers a score: without the limits the same rows come back in score order", () => {
    const rows = [place("a", 0.9, { pricePerHead: 5000 }), place("b", 0.8, { pricePerHead: 100 }), place("c", 0.7, { ageLimit: 21 })];
    expect(ids(explore(rows, { window: "tonight" }, SAT_1200).cards)).toEqual(["a", "b", "c"]);
    expect(ids(explore(rows, request, SAT_1200).cards)).toEqual(["b"]);
  });

  it("hours are counted before limits, so a row is in one count only", () => {
    const out = explore(
      [place("closed-and-pricey", 0.9, { pricePerHead: 9000, openSpans: [open("2026-12-05T08:00", "2026-12-05T12:00")] })],
      request,
      SAT_1200,
    );
    expect(out).toEqual({ cards: [], leftOut: { hours: 1 } });
  });
});

describe("the same row sent twice (copies are joined before any rule)", () => {
  const weekend: ExploreRequest = { window: "weekend", limit: 40 };
  const both = <T,>(a: T, b: T) => [[a, b], [b, a]] as [T, T][];

  it("a cancelled or ended copy removes the row, in both orders", () => {
    for (const status of ["cancelled", "ended"]) {
      for (const pair of both(place("a", 0.9, { status }), place("a", 0.2))) {
        const out = explore([...pair, place("b", 0.5, { category: "drinks" })], weekend, SAT_1200);
        expect(ids(out.cards)).toEqual(["b"]);
        expect(out.leftOut).toEqual({});
      }
      for (const pair of both(place("a", 0.2, { status }), place("a", 0.9))) {
        const out = explore(pair, weekend, SAT_1200);
        expect(out.cards).toEqual([]);
        expect(out.leftOut).toEqual({});
      }
    }
  });

  it("a copy that hit a limit removes the row and it is counted once, in both orders, also with equal scores", () => {
    for (const score of [[0.9, 0.2], [0.2, 0.9], [0.5, 0.5]] as const) {
      for (const pair of both(place("a", score[0], { limitsHit: ["allergy"] }), place("a", score[1]))) {
        const out = explore(pair, weekend, SAT_1200);
        expect(out.cards).toEqual([]);
        expect(out.leftOut).toEqual({ allergy: 1 });
      }
    }
  });

  it("limits from different copies are joined", () => {
    const out = explore([place("a", 0.9, { limitsHit: ["diet"] }), place("a", 0.8, { limitsHit: ["allergy"] })], weekend, SAT_1200);
    expect(out.leftOut).toEqual({ allergy: 1 });
  });

  it("the highest price and age limit of the copies are checked, in both orders", () => {
    const request: ExploreRequest = { window: "weekend", filters: { pricePerHeadMax: 3000, minAge: 18 } };
    for (const pair of both(place("p", 0.9, { pricePerHead: 100 }), place("p", 0.2, { pricePerHead: 5000 }))) {
      const out = explore(pair, request, SAT_1200);
      expect(out.cards).toEqual([]);
      expect(out.leftOut).toEqual({ budget: 1 });
    }
    for (const pair of both(place("q", 0.9, { ageLimit: 16 }), place("q", 0.2, { ageLimit: 21 }))) {
      const out = explore(pair, request, SAT_1200);
      expect(out.cards).toEqual([]);
      expect(out.leftOut).toEqual({ age: 1 });
    }
  });

  it("clean copies still show once", () => {
    for (const pair of both(place("a", 0.9), place("a", 0.2))) {
      expect(ids(explore(pair, weekend, SAT_1200).cards)).toEqual(["a"]);
    }
  });
});

describe("mix rule: a reorder that keeps the rule is found", () => {
  const weekend: ExploreRequest = { window: "weekend", limit: 40 };
  const bars = (n: number, from = 0) => Array.from({ length: n }, (_, i) => place(`bar${from + i}`, 0.5 - (from + i) / 1000, { category: "drinks" }));
  const rests = (n: number) => Array.from({ length: n }, (_, i) => place(`rest${i}`, 0.9 - i / 1000, { category: "food" }));

  it("two restaurants above six bars: no run over 3, top card first, nothing lost", () => {
    const out = explore([...rests(2), ...bars(6)], weekend, SAT_1200);
    expect(exploreMixBreaks(out.cards)).toEqual([]);
    expect(out.cards[0]?.id).toBe("rest0");
    expect(out.cards).toHaveLength(8);
    expect(new Set(ids(out.cards)).size).toBe(8);
  });

  it("five restaurants above 15 bars, limit 20: no run over 3, top card first", () => {
    const out = explore([...rests(5), ...bars(15)], { window: "weekend", limit: 20 }, SAT_1200);
    expect(exploreMixBreaks(out.cards)).toEqual([]);
    expect(out.cards[0]?.id).toBe("rest0");
    expect(out.cards).toHaveLength(20);
  });

  it("with a limit smaller than the list the cut is the front of a list that keeps the rule", () => {
    const out = explore([...rests(5), ...bars(15)], { window: "weekend", limit: 10 }, SAT_1200);
    expect(out.cards).toHaveLength(10);
    expect(exploreMixBreaks(out.cards)).toEqual([]);
    expect(out.cards[0]?.id).toBe("rest0");
  });

  it("where no order can keep the rule, behaviour is as before and no card is lost", () => {
    const out = explore([place("grill", 0.99, { category: "food" }), ...bars(8)], weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["grill", ...bars(8).map((b) => b.id)].slice(0, 9));
    expect(out.cards).toHaveLength(9);
  });
});

describe("tonight events first", () => {
  it("every fitting event comes before any place or thing to do, even with the lowest score", () => {
    const out = explore(
      [
        place("p1", 0.99),
        place("p2", 0.98, { category: "drinks" }),
        activity("a1", 0.97, ["evening"]),
        event("e-low", 0.01, "2026-12-05T20:00"),
        event("e-lower", 0.001, "2026-12-05T22:00", undefined, { category: "comedy" }),
        event("e-not-tonight", 0.9, "2026-12-06T20:00"),
      ],
      { window: "tonight" },
      SAT_1200,
    );
    expect(ids(out.cards)).toEqual(["e-low", "e-lower", "p1", "p2", "a1"]);
    expect(out.leftOut).toEqual({ hours: 1 });
  });

  it("with more fitting events than the limit, the result is the events only, all of them", () => {
    const events = Array.from({ length: 25 }, (_, i) => event(`e${String(i).padStart(2, "0")}`, i / 100, "2026-12-05T20:00", undefined, { category: `c${i % 5}` }));
    const places = Array.from({ length: 30 }, (_, i) => place(`p${i}`, 0.9 - i / 100, { category: `c${i % 5}` }));
    const out = explore([...places, ...events], { window: "tonight", limit: 20 }, SAT_1200);
    expect(out.cards).toHaveLength(25);
    expect(out.cards.every((c) => c.kind === "event")).toBe(true);
    expect(ids(out.cards)[0]).toBe("e24");
    // With fewer events than the limit, the cut is the limit and the events lead.
    const few = explore([...places, ...events.slice(0, 5)], { window: "tonight", limit: 20 }, SAT_1200);
    expect(few.cards).toHaveLength(20);
    expect(few.cards.map((c) => c.kind)).toEqual([...Array(5).fill("event"), ...Array(15).fill("place")]);
  });

  it("other windows order by score across kinds, ties on id, and cut to the limit", () => {
    const rows = [
      place("b", 0.5),
      place("a", 0.5, { category: "drinks" }),
      event("e", 0.7, "2026-12-05T20:00"),
      activity("t", 0.9, ["evening"]),
    ];
    expect(ids(explore(rows, { window: "weekend" }, SAT_1200).cards)).toEqual(["t", "e", "a", "b"]);
    expect(ids(explore(rows, { window: "weekend", limit: 2 }, SAT_1200).cards)).toEqual(["t", "e"]);
    // A score that is not a number goes last; it is not lost.
    expect(ids(explore([place("odd", NaN), ...rows], { window: "weekend" }, SAT_1200).cards)).toEqual(["t", "e", "a", "b", "odd"]);
    const many = Array.from({ length: 60 }, (_, i) => place(`p${String(i).padStart(2, "0")}`, 1 - i / 100, { category: `c${i % 6}` }));
    expect(explore(many, { window: "weekend" }, SAT_1200).cards).toHaveLength(20);
    expect(explore(many, { window: "weekend", source: "tilly" }, SAT_1200).cards).toHaveLength(8);
    expect(explore(many, { window: "weekend", limit: 100 }, SAT_1200).cards).toHaveLength(40);
  });

  const arbRow = fc.record({
    id: fc.uuid(),
    score: fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.integer({ min: 0, max: 3 }).map((n) => n / 3)),
    kind: fc.constantFrom("event", "event", "place", "activity"),
    category: fc.constantFrom("music", "food", "drinks", "culture"),
    when: fc.constantFrom("tonight", "tonight", "tonight", "tomorrow", "this-morning", "cancelled", "blocked"),
  });

  it("property: no tonight event is dropped for its score", () => {
    fc.assert(
      fc.property(fc.array(arbRow, { maxLength: 70 }), fc.integer({ min: 1, max: 40 }), (xs, limit) => {
        const rows = [...new Map(xs.map((x) => [x.id, x])).values()];
        const candidates = rows.map((x): ExploreCandidate => {
          if (x.kind !== "event") return { kind: x.kind as "place" | "activity", id: x.id, score: x.score, category: x.category };
          const start = x.when === "tomorrow" ? "2026-12-06T20:00" : x.when === "this-morning" ? "2026-12-05T08:00" : "2026-12-05T20:00";
          return event(x.id, x.score, start, undefined, {
            category: x.category,
            status: x.when === "cancelled" ? "cancelled" : "scheduled",
            limitsHit: x.when === "blocked" ? ["age"] : [],
          });
        });
        const fitting = rows.filter((x) => x.kind === "event" && x.when === "tonight").map((x) => x.id);
        const out = explore(candidates, { window: "tonight", limit }, SAT_1200);
        const first = out.cards.slice(0, fitting.length);
        // Every fitting event is there, before anything else, and only fitting events are events.
        expect([...ids(first)].sort()).toEqual([...fitting].sort());
        expect(out.cards.slice(fitting.length).some((c) => c.kind === "event")).toBe(false);
        expect(out.cards).toHaveLength(Math.max(fitting.length, Math.min(limit, candidates.length - (rows.filter((x) => x.kind === "event").length - fitting.length))));
        // Places lead things to do.
        const rest = out.cards.slice(fitting.length).map((c) => c.kind);
        expect(rest.lastIndexOf("place")).toBeLessThan(rest.includes("activity") ? rest.indexOf("activity") : rest.length);
      }),
      { numRuns: 300 },
    );
  });
});

describe("mix rule", () => {
  const weekend: ExploreRequest = { window: "weekend", limit: 40 };

  it("never more than 3 of one category in a row when another is left", () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => place(`bar${i}`, 0.9 - i / 100, { category: "drinks" })),
      place("grill", 0.5, { category: "food" }),
      place("gallery", 0.4, { category: "culture" }),
      place("cafe", 0.3, { category: "food" }),
    ];
    const out = explore(rows, weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["bar0", "bar1", "bar2", "grill", "bar3", "bar4", "bar5", "gallery", "cafe"]);
    expect(exploreMixBreaks(out.cards)).toEqual([]);
  });

  it("when the cards left cannot be ordered to keep the rule, score order stands and no card is lost", () => {
    const rows = [
      place("grill", 0.99, { category: "food" }),
      ...Array.from({ length: 8 }, (_, i) => place(`bar${i}`, 0.9 - i / 100, { category: "drinks" })),
    ];
    const out = explore(rows, weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["grill", "bar0", "bar1", "bar2", "bar3", "bar4", "bar5", "bar6", "bar7"]);
    expect(exploreMixBreaks(out.cards)).toHaveLength(5);
  });

  it("no more than half of a screen from one area when another is left", () => {
    const rows = [
      ...Array.from({ length: 8 }, (_, i) => place(`w${i}`, 0.9 - i / 100, { category: `c${i % 4}`, areaId: "westlands" })),
      ...Array.from({ length: 6 }, (_, i) => place(`k${i}`, 0.5 - i / 100, { category: `c${i % 4}`, areaId: "kilimani" })),
    ];
    const out = explore(rows, weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["w0", "w1", "w2", "w3", "w4", "k0", "k1", "k2", "k3", "k4", "w5", "w6", "w7", "k5"]);
    // The screen slides (any 10 cards in a row). The greedy slot choice does not look ahead for the
    // area rule, so the last card still makes 6 Kilimani in the last 10; before it the rule holds.
    expect(exploreMixBreaks(out.cards)).toEqual(["card 13: 6 of 10 on the screen from area kilimani"]);
    expect(exploreMixBreaks(out.cards.slice(0, 13))).toEqual([]);
    // A smaller screen is an option.
    const small = explore(rows, weekend, SAT_1200, NAIROBI, { screen: 4 });
    expect(ids(small.cards).slice(0, 4)).toEqual(["w0", "w1", "k0", "k1"]);
    expect(exploreMixBreaks(small.cards, 4)).toEqual([]);
    expect(small.cards).toHaveLength(rows.length);
  });

  it("when one area is left, score order stands and no card is lost", () => {
    const rows = [
      ...Array.from({ length: 8 }, (_, i) => place(`w${i}`, 0.9 - i / 100, { category: `c${i % 4}`, areaId: "westlands" })),
      place("k0", 0.95, { category: "c9", areaId: "kilimani" }),
    ];
    const out = explore(rows, weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["k0", "w0", "w1", "w2", "w3", "w4", "w5", "w6", "w7"]);
  });

  it("rows with no category or no area never break the rule", () => {
    const rows = Array.from({ length: 12 }, (_, i) => place(`p${String(i).padStart(2, "0")}`, 0.9 - i / 100, { category: null, areaId: null }));
    const out = explore(rows, weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(rows.map((r) => r.id));
    expect(exploreMixBreaks(out.cards)).toEqual([]);
  });

  it("tonight: the mix is inside each group, so events stay first even when they are all one category", () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => event(`e${i}`, 0.5 - i / 100, "2026-12-05T20:00", undefined, { category: "music" })),
      ...Array.from({ length: 5 }, (_, i) => place(`bar${i}`, 0.9 - i / 100, { category: "drinks" })),
      place("grill", 0.1, { category: "food" }),
    ];
    const out = explore(rows, { window: "tonight" }, SAT_1200);
    expect(ids(out.cards)).toEqual(["e0", "e1", "e2", "e3", "e4", "bar0", "bar1", "bar2", "grill", "bar3", "bar4"]);
  });

  it("the same row sent twice shows once, with its higher score", () => {
    const out = explore([place("a", 0.2), place("b", 0.5, { category: "drinks" }), place("a", 0.9)], weekend, SAT_1200);
    expect(ids(out.cards)).toEqual(["a", "b"]);
  });

  const arbRow = fc.record({
    id: fc.uuid(),
    score: fc.oneof(fc.double({ min: 0, max: 1, noNaN: true }), fc.integer({ min: 0, max: 3 }).map((n) => n / 3)),
    kind: fc.constantFrom("place", "place", "event", "activity"),
    category: fc.constantFrom("food", "food", "food", "drinks", "nightlife", "culture", null),
    area: fc.constantFrom("westlands", "westlands", "kilimani", "karen", null),
  });
  const toCandidates = (xs: { id: string; score: number; kind: string; category: string | null; area: string | null }[]) =>
    [...new Map(xs.map((x) => [x.id, x])).values()].map((x): ExploreCandidate =>
      x.kind === "event"
        ? event(x.id, x.score, "2026-12-05T20:00", "2026-12-05T23:00", { category: x.category, areaId: x.area })
        : x.kind === "activity"
          ? activity(x.id, x.score, ["morning", "evening"], { category: x.category, areaId: x.area })
          : place(x.id, x.score, { category: x.category, areaId: x.area }));

  /**
   * The rule, slot by slot, checked from the outside: a card is open when it breaks no category
   * rule and the cards left can still keep it; among open cards (all cards when none is open) the
   * ones that break the area rule least go first, the best score first, ties on id.
   */
  function checkSlots(groups: ExploreCandidate[][], cards: ExploreCard[], screen: number): void {
    const half = Math.floor(screen / 2);
    const better = (a: ExploreCandidate, b: ExploreCandidate) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    let run = 0;
    let last: string | undefined;
    const placed: ExploreCandidate[] = [];
    let i = 0;
    for (const group of groups) {
      const left = [...group].sort(better);
      while (left.length > 0) {
        // A sliding screen: the area is counted over the last `screen - 1` cards placed.
        const recent = placed.slice(Math.max(0, placed.length - (screen - 1)));
        const breaks = (c: ExploreCandidate) =>
          (c.category && c.category === last && run >= 3 ? 2 : 0)
          + (c.areaId && recent.filter((x) => x.areaId === c.areaId).length >= half ? 1 : 0);
        // Open: breaks no category rule, and what is left after it can still keep the rule
        // (each category fits between the other cards, given the run so far).
        const isOpen = (c: ExploreCandidate) => {
          if (c.category && c.category === last && run >= 3) return false;
          const nextRun = c.category ? (c.category === last ? run + 1 : 1) : 0;
          const rest = left.filter((x) => x !== c);
          return [...new Set(rest.map((x) => x.category).filter(Boolean))].every((k) => {
            const n = rest.filter((x) => x.category === k).length;
            const room = k === c.category ? Math.max(0, 3 - nextRun) : 3;
            return n <= room + 3 * (rest.length - n);
          });
        };
        const pool = left.some(isOpen) ? left.filter(isOpen) : left;
        const least = Math.min(...pool.map(breaks));
        const expected = pool.find((c) => breaks(c) === least)!;
        const card = cards[i]!;
        expect(card.id).toBe(expected.id);
        left.splice(left.indexOf(expected), 1);
        run = expected.category && expected.category === last ? run + 1 : expected.category ? 1 : 0;
        last = expected.category ?? undefined;
        placed.push(expected);
        i++;
      }
    }
    expect(cards).toHaveLength(i);
  }

  it("property: holds whenever the cards left allow it, loses and doubles nothing, and is deterministic", () => {
    fc.assert(
      fc.property(
        fc.array(arbRow, { maxLength: 40 }),
        fc.constantFrom<ExploreWindowName>("weekend", "tonight"),
        fc.constantFrom(10, 4),
        (xs, name, screen) => {
          const candidates = toCandidates(xs);
          const request: ExploreRequest = { window: name, limit: 40 };
          const out = explore(candidates, request, SAT_1200, NAIROBI, { screen });
          // No card is lost or doubled.
          expect([...ids(out.cards)].sort()).toEqual(candidates.map((c) => c.id).sort());
          expect(out.leftOut).toEqual({});
          // The same input in any order gives the same output.
          const reversed = explore([...candidates].reverse(), request, SAT_1200, NAIROBI, { screen });
          const shuffled = explore([...candidates].sort((a, b) => (a.id < b.id ? -1 : 1)), request, SAT_1200, NAIROBI, { screen });
          expect(reversed).toEqual(out);
          expect(shuffled).toEqual(out);
          // The rule holds at every slot where the cards left allow it.
          const groups = name === "tonight"
            ? (["event", "place", "activity"] as const).map((k) => candidates.filter((c) => c.kind === k))
            : [candidates];
          checkSlots(groups, out.cards, screen);
          // With at most 3 of a category and at most half a screen of an area in the whole pool, nothing can break.
          const count = (key: "category" | "areaId") => Math.max(0, ...Object.values(
            candidates.reduce<Record<string, number>>((m, c) => (c[key] ? { ...m, [c[key]!]: (m[c[key]!] ?? 0) + 1 } : m), {})));
          if (count("category") <= 3 && count("areaId") <= Math.floor(screen / 2)) expect(exploreMixBreaks(out.cards, screen)).toEqual([]);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("property: bars above grills, no run is longer than 3 whenever any order can keep it", () => {
    // Every bar scores above every grill.
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 12 }), fc.integer({ min: 0, max: 12 }), (bars, grills) => {
        const rows = [
          ...Array.from({ length: bars }, (_, i) => place(`bar${String(i).padStart(2, "0")}`, 0.9 - i / 100, { category: "drinks" })),
          ...Array.from({ length: grills }, (_, i) => place(`grill${String(i).padStart(2, "0")}`, 0.5 - i / 100, { category: "food" })),
        ];
        const out = explore(rows, { window: "weekend", limit: 40 }, SAT_1200);
        expect(out.cards).toHaveLength(rows.length);
        const clean = exploreMixBreaks(out.cards).length === 0;
        // A list with no run over 3 exists when each side fits between the other.
        expect(clean).toBe(bars <= 3 * (grills + 1) && grills <= 3 * (bars + 1));
      }),
      { numRuns: 300 },
    );
  });
});

describe("kinds", () => {
  const rows = [
    place("p", 0.9),
    event("e", 0.8, "2026-12-05T20:00"),
    activity("a", 0.7, ["evening"]),
    { kind: "list", id: "l", score: 0.99 } as unknown as ExploreCandidate,
  ];

  it("a request for activities returns only activities", () => {
    const out = explore(rows, { window: "weekend", kinds: ["activity"] }, SAT_1200);
    expect(ids(out.cards)).toEqual(["a"]);
    expect(out.leftOut).toEqual({});
  });

  it("the default returns all three, and nothing else", () => {
    expect(ids(explore(rows, { window: "weekend" }, SAT_1200).cards)).toEqual(["p", "e", "a"]);
    expect(ids(explore(rows, { window: "weekend", kinds: [] }, SAT_1200).cards)).toEqual(["p", "e", "a"]);
    expect(ids(explore(rows, { window: "weekend", kinds: ["event", "place"] }, SAT_1200).cards)).toEqual(["p", "e"]);
  });
});

describe("pure", () => {
  const rows: ExploreCandidate[] = [
    place("p", 0.9, {
      areaId: "westlands",
      parts: { taste: 0.4, friends: { "friend-1": 0.9 } },
      flags: ["unconfirmed:diet:vegetarian"],
      display: { name: "Sample Grill" },
      pricePerHead: 1500,
      ageLimit: 0,
      limitsHit: [],
    }),
    event("e", 0.8, "2026-12-05T20:00", "2026-12-05T23:00", { status: "scheduled", parts: { buzz: 0.2 } }),
    activity("a", 0.7, ["evening"]),
    place("blocked", 0.99, { limitsHit: ["faith"] }),
  ];
  const request: ExploreRequest = { window: "tonight", for: { plan: "plan-1" }, source: "tilly" };

  it("never reads a clock or the network", () => {
    const expected = explore(rows, request, SAT_1200);
    const now = vi.spyOn(Date, "now");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.useFakeTimers({ now: new Date("1999-01-01T00:00:00Z") });
    try {
      now.mockClear();
      const w = resolveExploreWindow(request, SAT_1200, NAIROBI);
      const out = applyExploreRules(rows, request, w);
      expect(out).toEqual(expected);
      expect(now).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      now.mockRestore();
    }
  });

  it("nothing personal leaves: no score, no parts, no limit that was hit", () => {
    const out = explore(rows, request, SAT_1200);
    expect(out.cards).toEqual([
      { kind: "event", id: "e", category: "music", status: "scheduled", startsAt: "2026-12-05T17:00:00.000Z", endsAt: "2026-12-05T20:00:00.000Z", flags: [], display: {} },
      { kind: "place", id: "p", category: "food", areaId: "westlands", flags: ["unconfirmed:diet:vegetarian"], display: { name: "Sample Grill" } },
      { kind: "activity", id: "a", category: "culture", flags: [], display: {} },
    ]);
    const allowed = new Set(["kind", "id", "category", "areaId", "status", "startsAt", "endsAt", "flags", "display"]);
    for (const card of out.cards) expect(Object.keys(card).filter((k) => !allowed.has(k))).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/score|parts|friend-1|limitsHit|pricePerHead|plan-1/);
    expect(out.leftOut).toEqual({ faith: 1 });
  });

  it("does not change what it is given", () => {
    const frozen = rows.map((r) => Object.freeze({ ...r }));
    const before = JSON.stringify(frozen);
    const w = Object.freeze(resolveExploreWindow(request, SAT_1200, NAIROBI));
    applyExploreRules(Object.freeze(frozen), Object.freeze({ ...request }), w);
    expect(JSON.stringify(frozen)).toBe(before);
  });
});

describe("plmin5 fix1: review findings kept closed", () => {
  const wrong = (v: unknown) => v as never;
  const tonight: ExploreRequest = { window: "tonight", limit: 40 };

  it("numeric text and wrong types cannot slip past a hard limit", () => {
    const cap: ExploreRequest = { ...tonight, filters: { pricePerHeadMax: 3000, minAge: 18 } };
    const rows = [
      place("text-price", 0.9, { pricePerHead: wrong("5000.00") }),
      place("text-ok", 0.8, { pricePerHead: wrong("2000") }),
      place("junk-price", 0.7, { pricePerHead: wrong("cheap") }),
      place("text-age", 0.6, { ageLimit: wrong("21") }),
      place("junk-age", 0.5, { ageLimit: wrong("adults") }),
    ];
    const out = explore(rows, cap, SAT_1200);
    expect(ids(out.cards)).toEqual(["text-ok"]);
    expect(out.leftOut).toEqual({ age: 2, budget: 2 });
  });

  it("any non-empty limitsHit value is a hit, whatever its shape", () => {
    const shapes = ["allergy", "{allergy}", [{ limit: "allergy" }], { allergy: true }];
    for (const [i, hit] of shapes.entries()) {
      const out = explore([place(`p${i}`, 0.5, { limitsHit: wrong(hit) })], tonight, SAT_1200);
      expect(out.cards).toEqual([]);
      expect(total(out.leftOut)).toBe(1);
    }
    expect(explore([place("clean", 0.5, { limitsHit: wrong("") })], tonight, SAT_1200).cards).toHaveLength(1);
  });

  it("a known price wins over the free flag", () => {
    const rows = [place("liar", 0.5, { free: true, pricePerHead: 5000 })];
    expect(explore(rows, { ...tonight, filters: { pricePerHeadMax: 3000 } }, SAT_1200).leftOut).toEqual({ budget: 1 });
    expect(explore(rows, { ...tonight, filters: { free: true } }, SAT_1200).leftOut).toEqual({ budget: 1 });
  });

  it("asked day parts that the window no longer has leave nothing, known hours or not", () => {
    const out = explore([place("unknown-hours", 0.5)], { window: "today", dayParts: ["late"] }, SAT_1200);
    expect(out).toEqual({ cards: [], leftOut: { hours: 1 } });
  });

  it("a city with no time zone is an error, never the machine's zone", () => {
    const none = { timeZone: wrong(undefined), holidays: [] } as CityCalendar;
    expect(() => resolveExploreWindow({ window: "today" }, TUE_1000, none)).toThrow(RangeError);
    expect(() => dayPartsBetween(eat("2026-12-05T20:00"), eat("2026-12-05T22:00"), none, 30)).toThrow(RangeError);
    expect(() => cityIso(TUE_1000, wrong(undefined))).toThrow(RangeError);
    expect(() => cityIso(TUE_1000, wrong(""))).toThrow(RangeError);
  });

  it("time text must carry the full form with its offset", () => {
    const at = (text: string) => ids(explore([event("e", 0.5, "2026-12-05T20:00", undefined, { startsAt: text })], tonight, SAT_1200).cards);
    expect(at("21:00:00 2026-12-05")).toEqual([]);
    expect(at("2026-12-05T21:00:00-05")).toEqual([]);
    expect(at("2026-12-05T21:00:00+03:00")).toEqual(["e"]);
    expect(at("2026-12-05 21:00:00+03:00")).toEqual(["e"]);
  });

  it("only a fixed list of keys leaves in leftOut, and display shows no score, parts, weight or cost", () => {
    const out = explore([place("p", 0.5, { limitsHit: ["allergy:member-7"] })], tonight, SAT_1200);
    expect(out.leftOut).toEqual({ other: 1 });
    const shown = explore([
      place("q", 0.5, {
        flags: ["ok", wrong(7)],
        display: { name: "Sample Grill", score: 0.9, parts: { a: 1 }, nested: { weight: 2, keep: [{ Cost: 3, tag: "x" }] } },
      }),
    ], tonight, SAT_1200);
    expect(shown.cards[0]!.flags).toEqual(["ok"]);
    expect(shown.cards[0]!.display).toEqual({ name: "Sample Grill", nested: { keep: [{ tag: "x" }] } });
  });

  it("a short row across 17:00 goes to the window with the larger share, the earlier on a tie", () => {
    const todayAt = (c: ExploreCandidate) => ids(explore([c], { window: "today" }, SAT_1200).cards);
    const nightAt = (c: ExploreCandidate) => ids(explore([c], { window: "tonight" }, SAT_1200).cards);
    const tie = event("tie", 0.5, "2026-12-05T16:40", "2026-12-05T17:20");
    expect([todayAt(tie), nightAt(tie)]).toEqual([["tie"], []]);
    const later = event("later", 0.5, "2026-12-05T16:45", "2026-12-05T17:20");
    expect([todayAt(later), nightAt(later)]).toEqual([[], ["later"]]);
    const spot = place("spot", 0.5, { openSpans: [open("2026-12-05T16:10", "2026-12-05T17:50")] });
    expect([todayAt(spot), nightAt(spot)]).toEqual([["spot"], []]);
  });

  it("the area share is counted over any 10 cards in a row, not fixed pages", () => {
    const rows = [
      ...Array.from({ length: 5 }, (_, i) => place(`k${i}`, 0.9 - i / 100, { category: `c${i % 4}`, areaId: "kilimani" })),
      ...Array.from({ length: 10 }, (_, i) => place(`w${i}`, 0.8 - i / 100, { category: `c${i % 4}`, areaId: "westlands" })),
      ...Array.from({ length: 5 }, (_, i) => place(`n${i}`, 0.6 - i / 100, { category: `c${i % 4}`, areaId: "karen" })),
    ];
    expect(exploreMixBreaks(rows).length).toBeGreaterThan(0);
    const out = explore(rows, { window: "weekend", limit: 40 }, SAT_1200);
    expect(out.cards).toHaveLength(20);
    expect(exploreMixBreaks(out.cards)).toEqual([]);
  });

  it("a permanently closed place never shows and is not counted", () => {
    const out = explore([place("gone", 0.5, { status: "closed_permanently" })], tonight, SAT_1200);
    expect(out).toEqual({ cards: [], leftOut: {} });
  });

  it("a kind or day part the API does not know is an error, not 'all'", () => {
    expect(() => withExploreDefaults({ kinds: wrong(["bogus"]) })).toThrow(RangeError);
    expect(() => resolveExploreWindow({ window: "tonight", dayParts: wrong(["bogus"]) }, SAT_1200, NAIROBI)).toThrow(RangeError);
  });
});

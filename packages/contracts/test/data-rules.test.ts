// pu1: the shared data rules every full-data screen uses (briefs/pu1-full-data.md, section 2).
// All times are Nairobi wall-clock times turned into instants: Nairobi is UTC+3 all year.
import { describe, expect, it, vi } from "vitest";
import {
  DataSourceList,
  TrendRecord,
  buildEventsList,
  buildTrendFeed,
  checkedEvent,
  checkedPlace,
  creditLine,
  exactCount,
  isEventsStale,
  isLive,
  isPlaceStale,
  isTrendStale,
  livePlaceFacts,
  nairobiDayKey,
  openStatusLine,
  photoCredit,
  roundDownCount,
  savedLine,
  trendWhy,
  updatedAgo,
  type DataSource,
  type EventRecord,
} from "../src/data-rules";

/** A Nairobi wall-clock time in December 2026 as an ISO instant. 11 Dec 2026 is a Friday. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm)).toISOString();
const NOW = new Date(at(11, 18, 0));
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const src = (id: DataSource["id"], state: DataSource["state"] = "on"): DataSource => ({
  id, label: id, gives: "test", group: id, cadence: "weekly", state, lastOkAt: at(11, 6),
});
const ALL_ON: DataSource[] = (["overture", "openstreetmap", "foursquare_open", "venue_claim", "venue_site", "gmaps_public", "tiktok_cc", "instagram_public", "ticket_seller", "takes"] as const).map((id) => src(id));
const pause = (reg: DataSource[], ...ids: DataSource["id"][]) => reg.map((s) => (ids.includes(s.id) ? { ...s, state: "paused" as const } : s));

describe("stale limits: one helper each, edges exact", () => {
  it("a place is stale only after more than 7 days", () => {
    expect(isPlaceStale(new Date(NOW.getTime() - 7 * DAY).toISOString(), NOW)).toBe(false);
    expect(isPlaceStale(new Date(NOW.getTime() - 7 * DAY - 1).toISOString(), NOW)).toBe(true);
    expect(isPlaceStale(null, NOW)).toBe(true);
  });
  it("trends are stale only after more than 2 hours: one missed hourly run is not stale", () => {
    expect(isTrendStale(new Date(NOW.getTime() - 119 * 60_000).toISOString(), NOW)).toBe(false);
    expect(isTrendStale(new Date(NOW.getTime() - 2 * HOUR).toISOString(), NOW)).toBe(false);
    expect(isTrendStale(new Date(NOW.getTime() - 2 * HOUR - 1).toISOString(), NOW)).toBe(true);
    expect(isTrendStale(null, NOW)).toBe(true);
  });
  it("events are stale when the daily run did not finish today, Nairobi time", () => {
    expect(isEventsStale(at(11, 0, 1), NOW)).toBe(false);
    expect(isEventsStale(at(10, 23, 59), NOW)).toBe(true);
    // 23:30 UTC on 10 Dec is 02:30 on 11 Dec in Nairobi: today.
    expect(isEventsStale("2026-12-10T23:30:00Z", NOW)).toBe(false);
    expect(isEventsStale(null, NOW)).toBe(true);
  });
});

describe("checked dates", () => {
  it("a place says Checked <day month>, in Nairobi time", () => {
    expect(checkedPlace(at(8, 10), NOW)).toEqual({ text: "Checked 8 Dec", stale: false });
    // 22:30 UTC on 4 Dec is 01:30 on 5 Dec in Nairobi.
    expect(checkedPlace("2026-12-04T22:30:00Z", NOW).text).toBe("Checked 5 Dec");
    expect(checkedPlace(at(3, 10), NOW)).toEqual({ text: "Checked 3 Dec", stale: true });
    expect(checkedPlace(null, NOW)).toEqual({ text: "Not checked yet", stale: true });
  });
  it("an event says today with the time, or the date", () => {
    expect(checkedEvent(at(11, 16), NOW)).toBe("Checked today 4pm");
    expect(checkedEvent(at(11, 17, 40), NOW)).toBe("Checked today 5:40pm");
    expect(checkedEvent(at(10, 6), NOW)).toBe("Checked yesterday 6am");
    expect(checkedEvent(at(9, 6), NOW)).toBe("Checked 9 Dec 6am");
  });
  it("a trend run says how long ago", () => {
    expect(updatedAgo(new Date(NOW.getTime() - 20 * 60_000).toISOString(), NOW)).toBe("Updated 20 min ago");
    expect(updatedAgo(new Date(NOW.getTime() - 30_000).toISOString(), NOW)).toBe("Updated just now");
    expect(updatedAgo(new Date(NOW.getTime() - 4 * HOUR).toISOString(), NOW)).toBe("Updated 4 hr ago");
    expect(updatedAgo(at(8, 10), NOW)).toBe("Updated 8 Dec");
    expect(updatedAgo(null, NOW)).toBe("Not updated yet");
  });
  it("the same date shows whatever time zone the device is in", () => {
    vi.stubEnv("TZ", "America/Los_Angeles");
    try {
      expect(checkedPlace("2026-12-04T22:30:00Z", NOW).text).toBe("Checked 5 Dec");
      expect(nairobiDayKey("2026-12-10T21:30:00Z")).toBe("2026-12-11");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("open status", () => {
  it("says open only when checked and online", () => {
    expect(openStatusLine({ state: "open", time: "1am" }, { stale: false, offline: false })).toBe("Open till 1am");
    expect(openStatusLine({ state: "opens", time: "5pm" }, { stale: false, offline: false })).toBe("Opens 5pm");
    expect(openStatusLine({ state: "closed", time: null }, { stale: false, offline: false })).toBe("Closed now");
    expect(openStatusLine({ state: "unknown", time: null }, { stale: false, offline: false })).toBe("Hours not known");
    expect(openStatusLine(null, { stale: false, offline: false })).toBe("Hours not known");
  });
  it("a stale place never claims open: usually", () => {
    expect(openStatusLine({ state: "open", time: "midnight" }, { stale: true, offline: false })).toBe("Usually open till midnight");
    expect(openStatusLine({ state: "opens", time: "5pm" }, { stale: true, offline: false })).toBe("Usually opens 5pm");
    expect(openStatusLine({ state: "closed", time: null }, { stale: true, offline: false })).toBe("Hours may have changed");
  });
  it("offline shows no open status at all", () => {
    expect(openStatusLine({ state: "open", time: "1am" }, { stale: false, offline: true })).toBeNull();
    expect(savedLine(at(11, 17, 12), at(8, 10))).toBe("Saved at 5:12pm · checked 8 Dec");
  });
});

describe("counts: rounded down, never exact for social", () => {
  it("rounds down as Question 4 recommends", () => {
    expect(roundDownCount(0)).toBe("0");
    expect(roundDownCount(7)).toBe("7");
    expect(roundDownCount(10)).toBe("10+");
    expect(roundDownCount(129)).toBe("120+");
    expect(roundDownCount(999)).toBe("990+");
    expect(roundDownCount(1000)).toBe("1,000+");
    expect(roundDownCount(1299)).toBe("1,200+");
    expect(roundDownCount(24_399)).toBe("24,300+");
  });
  it("never rounds up and refuses nonsense", () => {
    for (const n of [10, 11, 19, 99, 100, 101, 1001, 1099, 54321]) {
      const shown = Number(roundDownCount(n).replace(/[+,]/g, ""));
      expect(shown).toBeLessThanOrEqual(n);
    }
    expect(() => roundDownCount(-1)).toThrow();
    expect(() => roundDownCount(1.5)).toThrow();
  });
  it("Takes are our own and exact", () => {
    expect(exactCount(6)).toBe("6");
    expect(exactCount(1234)).toBe("1,234");
  });
});

describe("credits", () => {
  it("names the source and the date", () => {
    expect(creditLine("gmaps_public", at(8, 10))).toBe("From Google Maps public page · checked 8 Dec");
    expect(photoCredit("venue_site")).toBe("Photo: the venue's own site");
    expect(photoCredit("venue_claim")).toBe("Photo: the venue (claimed page)");
  });
});

describe("the source registry", () => {
  it("a paused or unknown source is never live", () => {
    const reg = pause(ALL_ON, "tiktok_cc");
    expect(isLive(reg, "instagram_public")).toBe(true);
    expect(isLive(reg, "tiktok_cc")).toBe(false);
    expect(isLive(reg.filter((s) => s.id !== "takes"), "takes")).toBe(false);
  });
  it("the registry has no room for people's data", () => {
    expect(DataSourceList.safeParse([{ ...src("tiktok_cc"), handle: "@someone" }]).success).toBe(false);
  });
});

const trend = (placeId: string, name: string, tiktok: number, insta: number, extra: Partial<TrendRecord> = {}): TrendRecord =>
  TrendRecord.parse({
    placeId, name, kind: "Rooftop bar", area: "Westlands",
    counts: {
      tiktok_cc: { week: tiktok, lastWeek: tiktok, daily: [1, 1, 1, 1, 1, 1, tiktok - 6] },
      instagram_public: { week: insta, lastWeek: insta, daily: [0, 0, 0, 0, 0, 0, insta] },
      takes: { week: 6 },
    },
    newOnFeed: false,
    ...extra,
  });
const RUN = new Date(NOW.getTime() - 20 * 60_000).toISOString();

describe("the trending feed", () => {
  const trends = [
    trend("p-kona", "Kona Late", 40, 25, { area: "Westlands" }),
    trend("p-stage", "Stage Nine Bar", 70, 55, { area: "Westlands", counts: { tiktok_cc: { week: 70, lastWeek: 30, daily: [10, 10, 10, 10, 10, 10, 10] }, instagram_public: { week: 55, lastWeek: 30, daily: [5, 5, 5, 10, 10, 10, 10] }, takes: { week: 6 } } }),
    trend("p-leaf", "Leaf Garden", 9, 9, { area: "Karen" }),
    trend("p-moto", "Moto Choma Garden", 15, 10, { area: "Karen", newOnFeed: true }),
  ];

  it("ranks by this week's public counts, rounded, with source names and badges", () => {
    const f = buildTrendFeed({ trends, registry: ALL_ON, lastRunAt: RUN, area: null, now: NOW });
    expect(f.state).toBe("ready");
    if (f.state !== "ready") return;
    expect(f.rows.map((r) => [r.rank, r.name, r.countLine, r.sourcesLine, r.badge])).toEqual([
      [1, "Stage Nine Bar", "120+ posts this week", "TikTok, Instagram", "Rising"],
      [2, "Kona Late", "60+ posts this week", "TikTok, Instagram", null],
      [3, "Moto Choma Garden", "20+ posts this week", "TikTok, Instagram", "New"],
    ]);
    expect(f.headLine).toBe("Updated 20 min ago · Counts this week");
    expect(f.stale).toBe(false);
    expect(f.pausedNote).toBeNull();
  });

  it("a place under 20 public posts this week does not appear; Takes do not count toward it", () => {
    const f = buildTrendFeed({ trends: [trend("p-leaf", "Leaf Garden", 10, 9)], registry: ALL_ON, lastRunAt: RUN, area: null, now: NOW });
    expect(f.state).toBe("none");
    const g = buildTrendFeed({ trends: [trend("p-leaf", "Leaf Garden", 10, 10)], registry: ALL_ON, lastRunAt: RUN, area: null, now: NOW });
    expect(g.state === "ready" && g.rows.length).toBe(1);
  });

  it("an area with nothing over the line says so, and that no source is paused", () => {
    const f = buildTrendFeed({ trends: [trends[2]!], registry: ALL_ON, lastRunAt: RUN, area: "Karen", now: NOW });
    expect(f).toEqual({
      state: "none",
      title: "Nothing trending in Karen",
      body: "A place needs 20+ public posts this week to show here. No source is paused.",
    });
  });

  it("with TikTok paused, counts use Instagram only and no TikTok number appears", () => {
    const f = buildTrendFeed({ trends, registry: pause(ALL_ON, "tiktok_cc"), lastRunAt: RUN, area: null, now: NOW });
    expect(f.state).toBe("ready");
    if (f.state !== "ready") return;
    expect(f.rows.map((r) => [r.name, r.countLine, r.sourcesLine])).toEqual([
      ["Stage Nine Bar", "50+ posts this week", "Instagram"],
      ["Kona Late", "20+ posts this week", "Instagram"],
    ]);
    expect(f.pausedNote).toBe("TikTok counts are paused for now. These use Instagram public counts only.");
    expect(JSON.stringify(f)).not.toMatch(/TikTok,|120\+|70/);
  });

  it("with both trend sources paused, the whole block is paused and carries no counts", () => {
    const f = buildTrendFeed({ trends, registry: pause(ALL_ON, "tiktok_cc", "instagram_public"), lastRunAt: RUN, area: null, now: NOW });
    expect(f).toEqual({ state: "paused" });
  });

  it("over 2 hours old the counts stay and say when they are from", () => {
    const f = buildTrendFeed({ trends, registry: ALL_ON, lastRunAt: at(11, 14), area: null, now: NOW });
    expect(f.state === "ready" && [f.stale, f.staleLine, f.rows.length]).toEqual([true, "These counts are from 2pm. Trends normally refresh every hour.", 3]);
  });

  it("stale counts from another day name the day; a feed never run is stale with a banner", () => {
    const f = buildTrendFeed({ trends, registry: ALL_ON, lastRunAt: at(10, 14), area: null, now: NOW });
    expect(f.state === "ready" && f.staleLine).toBe("These counts are from yesterday at 2pm. Trends normally refresh every hour.");
    const g = buildTrendFeed({ trends, registry: ALL_ON, lastRunAt: null, area: null, now: NOW });
    expect(g.state === "ready" && [g.stale, g.staleLine]).toEqual([true, "Trend counts have not been updated yet."]);
  });

  it("stale data never claims nothing is trending: it keeps the stale banner instead", () => {
    const f = buildTrendFeed({ trends: [], registry: ALL_ON, lastRunAt: at(10, 20), area: null, now: NOW });
    expect(f.state === "ready" && [f.rows.length, f.stale]).toEqual([0, true]);
  });

  it("offline shows the saved list with its time and makes no Updated claim", () => {
    const f = buildTrendFeed({ trends, registry: ALL_ON, lastRunAt: RUN, area: null, now: NOW, savedAt: at(11, 17, 12) });
    expect(f.state === "ready" && f.headLine).toBe("Saved at 5:12pm · Counts this week");
    expect(JSON.stringify(f)).not.toContain("Updated");
  });

  it("a trend record that carries a poster's name, handle or photo does not parse", () => {
    const good = { placeId: "p", name: "Kona Late", kind: "Bar", area: "Westlands", counts: { takes: { week: 1 } }, newOnFeed: false };
    expect(TrendRecord.safeParse(good).success).toBe(true);
    for (const extra of [{ posterName: "x" }, { handle: "@x" }, { posterPhoto: "https://example.com/a.jpg" }, { posts: [{ author: "x" }] }]) {
      expect(TrendRecord.safeParse({ ...good, ...extra }).success).toBe(false);
    }
    expect(TrendRecord.safeParse({ ...good, counts: { tiktok_cc: { week: 1, lastWeek: 0, daily: [0, 0, 0, 0, 0, 0, 1], handle: "@x" } } }).success).toBe(false);
  });

  it("why: counts by live source, Takes exact, a 7-day chart from live sources only", () => {
    const w = trendWhy(trends[1]!, pause(ALL_ON, "tiktok_cc"), at(11, 17, 40), NOW);
    expect(w.rows).toEqual([
      { source: "instagram_public", label: "Instagram (public post counts)", count: "50+" },
      { source: "takes", label: "Takes on Plansy", count: "6" },
    ]);
    expect(w.foot).toBe("Checked 5:40pm. Numbers are rounded down.");
    expect(w.daily.map((d) => d.count)).toEqual([5, 5, 5, 10, 10, 10, 10]);
    expect([w.daily[0]!.label, w.daily[6]!.label]).toEqual(["Sat", "Fri"]);
  });
});

const ev = (id: string, startsAt: string, extra: Partial<EventRecord> = {}): EventRecord => ({
  id, name: id, placeId: "p-sauti", venueName: "Sauti Lounge", startsAt, endsAt: null, priceMinor: 150_000, currency: "KES",
  ticketState: "on_sale", source: "ticket_seller", checkedAt: at(11, 16), tags: [], ...extra,
});

describe("the events list", () => {
  const events = [
    ev("Past gig", at(11, 17)),
    ev("Benga Thursday", at(11, 21), { ticketState: "few_left", tags: ["live_music"] }),
    ev("Late set", "2026-12-11T23:30:00Z", { priceMinor: null, source: "venue_site", ticketState: null }), // 02:30 on 12 Dec
    ev("Night market", at(13, 17), { priceMinor: null, source: "venue_site", ticketState: null }),
    ev("Sundowner set", at(24, 18)),
    ev("Too far", at(25, 18)),
  ];

  it("lists from now to 14 days ahead, grouped by Nairobi day, with no past events", () => {
    const l = buildEventsList({ events, registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "next14" });
    expect(l.state).toBe("ready");
    if (l.state !== "ready") return;
    expect(l.days.map((d) => [d.label, d.rows.map((r) => r.name)])).toEqual([
      ["Fri 11 Dec", ["Benga Thursday"]],
      ["Sat 12 Dec", ["Late set"]],
      ["Sun 13 Dec", ["Night market"]],
      ["Thu 24 Dec", ["Sundowner set"]],
    ]);
    expect(l.headLine).toBe("Updated today 6am · Fri 11 to Thu 24 Dec");
    expect(l.days[0]!.rows[0]).toMatchObject({ time: "9pm", price: "KES 1,500", source: "ticket seller", tag: "Few left" });
    expect(l.days[1]!.rows[0]).toMatchObject({ time: "2:30am", price: "Free", source: "venue site", tag: null });
    expect(l.staleLine).toBeNull();
  });

  it("can keep an event until its end instead, as one setting (T25)", () => {
    const running = ev("Running", at(11, 17), { endsAt: at(11, 23) });
    const start = buildEventsList({ events: [running], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "next14" });
    const end = buildEventsList({ events: [running], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "next14", dropAt: "end" });
    expect(start.state).toBe("empty");
    expect(end.state === "ready" && end.days[0]!.rows[0]!.name).toBe("Running");
  });

  it("Tonight with nothing names the next day that has events", () => {
    const l = buildEventsList({ events: events.filter((e) => e.id === "Night market"), registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "tonight" });
    expect(l).toEqual({ state: "empty", title: "Nothing listed for tonight", body: "The next events are on Sunday.", action: "next14" });
  });

  it("Tonight runs until 5am, so a 2:30am set counts", () => {
    const l = buildEventsList({ events, registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "tonight" });
    expect(l.state === "ready" && l.days.flatMap((d) => d.rows.map((r) => r.name))).toEqual(["Benga Thursday", "Late set"]);
  });

  it("after midnight, Tonight still ends at 5am this morning, not tomorrow", () => {
    const lateNow = new Date(at(12, 2));
    const l = buildEventsList({ events: [ev("Still on", at(12, 3)), ev("Sat lunch", at(12, 14)), ev("Sat night", at(12, 21))], registry: ALL_ON, runFinishedAt: at(12, 1), now: lateNow, chip: "tonight" });
    expect(l.state === "ready" && l.days.flatMap((d) => d.rows.map((r) => r.name))).toEqual(["Still on"]);
  });

  it("a zero price is free; an empty Tickets chip says so plainly", () => {
    const l = buildEventsList({ events: [ev("Zero", at(12, 20), { priceMinor: 0, source: "venue_site" })], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "free" });
    expect(l.state === "ready" && l.days[0]!.rows[0]!.price).toBe("Free");
    const t = buildEventsList({ events: [], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "tickets" });
    expect(t.state === "empty" && t.title).toBe("No ticketed events listed");
  });

  it("a run that did not finish today is stale; past events still drop by time", () => {
    const l = buildEventsList({ events, registry: ALL_ON, runFinishedAt: at(10, 6), now: NOW, chip: "next14" });
    expect(l.state === "ready" && l.staleLine).toBe("Events were last updated yesterday at 6am. Times and prices may have changed.");
    expect(JSON.stringify(l)).not.toContain("Past gig");
  });

  it("with the ticket seller paused, ticketed events and their prices are gone", () => {
    const reg = pause(ALL_ON, "ticket_seller");
    const l = buildEventsList({ events, registry: reg, runFinishedAt: at(11, 6), now: NOW, chip: "tickets" });
    expect(l.state).toBe("source-off");
    if (l.state !== "source-off") return;
    expect(l.body).toBe("Ticket seller pages are paused for now, so ticketed events are not shown. Free events from venue sites are below.");
    expect(l.days.flatMap((d) => d.rows.map((r) => [r.name, r.price]))).toEqual([["Late set", "Free"], ["Night market", "Free"]]);
    const all = buildEventsList({ events, registry: reg, runFinishedAt: at(11, 6), now: NOW, chip: "next14" });
    expect(JSON.stringify(all)).not.toMatch(/KES|ticket seller/);
  });

  it("chips: free, live music and this weekend", () => {
    const names = (chip: Parameters<typeof buildEventsList>[0]["chip"]) => {
      const l = buildEventsList({ events, registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip });
      return l.state === "ready" ? l.days.flatMap((d) => d.rows.map((r) => r.name)) : l.state;
    };
    expect(names("free")).toEqual(["Late set", "Night market"]);
    expect(names("live_music")).toEqual(["Benga Thursday"]);
    expect(names("weekend")).toEqual(["Benga Thursday", "Late set", "Night market"]);
  });

  it("groups by Nairobi day even near midnight and in another device zone", () => {
    vi.stubEnv("TZ", "Pacific/Auckland");
    try {
      const l = buildEventsList({ events: [ev("A", at(12, 23, 59)), ev("B", at(13, 0, 0))], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "next14" });
      expect(l.state === "ready" && l.days.map((d) => [d.label, d.rows[0]!.time])).toEqual([["Sat 12 Dec", "11:59pm"], ["Sun 13 Dec", "midnight"]]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("place facts", () => {
  it("lists each fact with its source and date, says when no source has it, and hides switched-off sources", () => {
    const facts = livePlaceFacts(
      [
        { field: "address", sources: ["overture", "openstreetmap"], checkedAt: at(8, 10) },
        { field: "rating", sources: ["gmaps_public"], checkedAt: at(8, 10) },
        { field: "phone", sources: [], checkedAt: null },
      ],
      pause(ALL_ON, "gmaps_public"),
    );
    expect(facts).toEqual([
      { field: "address", label: "Address", line: "Overture, OpenStreetMap · checked 8 Dec", missing: false },
      { field: "rating", label: "Rating", line: "No source has it yet", missing: true },
      { field: "phone", label: "Phone", line: "No source has it yet", missing: true },
    ]);
  });
});

// ---------------------------------------------------------------------------------------------------
// pu1b: the place page, the event page, events offline and low data.
import { LOW_DATA_BANNER, PlaceRecord, buildEventView, buildPlaceView, showPhoto, priceAge, trendingHead } from "../src/data-rules";

const fullPlace = (extra: Partial<PlaceRecord> = {}): PlaceRecord =>
  PlaceRecord.parse({
    id: "p-mlima", name: "Mlima Rooftop", kind: "Rooftop bar", area: "Westlands", distanceM: 1200,
    openStatus: { state: "open", time: "1am" },
    hours: { days: [{ day: "Mon", range: "4pm to midnight" }, { day: "Fri", range: "4pm to 1am" }], source: "venue_site", checkedAt: at(8, 10) },
    rating: { value: 4.43, count: 1234, source: "gmaps_public", checkedAt: at(8, 10) },
    photos: [{ url: "https://example.com/u1/a.jpg", source: "venue_site", alt: "The roof terrace" }, { url: "https://example.com/u1/b.jpg", source: "venue_claim", alt: "The bar" }],
    menu: { items: [{ item: "Masala fries", priceMinor: 65_000 }], avgPerPersonMinor: 180_000, currency: "KES", source: "venue_site", checkedAt: at(8, 10) },
    eventIds: ["e-sundowner"],
    facts: [{ field: "address", sources: ["overture", "openstreetmap"], checkedAt: at(8, 10) }, { field: "phone", sources: [], checkedAt: null }],
    lastCheckedAt: at(8, 10),
    takesPlansyBookings: true,
    ...extra,
  });

describe("the place page", () => {
  it("place: open status with its checked date, rating with source and rounded count, hours with today, menu, credit on the photo", () => {
    const v = buildPlaceView(fullPlace(), ALL_ON, NOW, { offline: false });
    expect(v.kindLine).toBe("Rooftop bar · Westlands · 1.2 km");
    expect([v.openLine, v.checked]).toEqual(["Open till 1am", { text: "Checked 8 Dec", stale: false }]);
    expect(v.hero).toEqual({ kind: "photo", url: "https://example.com/u1/a.jpg", alt: "The roof terrace", count: "1 of 2", credit: "Photo: the venue's own site" });
    expect(v.rating).toEqual({ value: "4.4", count: "1,200+ ratings", credit: "From Google Maps public page · checked 8 Dec" });
    expect(v.hours!.rows.map((r) => [r.day, r.today])).toEqual([["Mon", false], ["Fri", true]]);
    expect(v.hours!.foot).toBe("From the venue's own site · checked 8 Dec");
    expect(v.menu).toEqual({ items: [{ item: "Masala fries", price: "KES 650" }], avg: "About KES 1,800 a person", foot: "From the venue's own site · checked 8 Dec", note: "Prices can change" });
    expect(v.staleBanner).toBeNull();
    expect(v.bareNote).toBeNull();
    expect(v.actions).toEqual(["Add to plan", "Book with Tilly"]);
    expect(v.tableAlert).toBe(true);
    expect(v.photos.map((p) => p.credit)).toEqual(["Photo: the venue's own site", "Photo: the venue (claimed page)"]);
  });

  it("place-stale: never says open, and says how long since the check on the page and the hours", () => {
    const v = buildPlaceView(fullPlace({ lastCheckedAt: at(19, 10).replace("2026-12-19", "2026-11-19"), openStatus: { state: "open", time: "midnight" } }), ALL_ON, NOW, { offline: false });
    expect(v.openLine).toBe("Usually open till midnight");
    expect(v.checked).toEqual({ text: "Checked 19 Nov", stale: true });
    expect(v.staleBanner).toBe("We haven't checked this place for 3 weeks. Hours and prices may have changed.");
    expect(v.hours!.foot).toBe("From the venue's own site · checked 8 Dec · may have changed");
  });

  it("place-bare: drawn art, missing blocks left out, the bare note, Add to plan and Directions", () => {
    const v = buildPlaceView(fullPlace({ photos: [], rating: null, menu: null, hours: null, eventIds: [], openStatus: null, distanceM: null, takesPlansyBookings: false }), ALL_ON, NOW, { offline: false });
    expect(v.hero).toEqual({ kind: "art", tag: "Drawn art, no photo yet" });
    expect([v.rating, v.menu, v.hours]).toEqual([null, null, null]);
    expect(v.openLine).toBe("Hours not known");
    expect(v.kindLine).toBe("Rooftop bar · Westlands");
    expect(v.bareNote).toBe("We know little about this place yet. Going? Leave a Take and help others.");
    expect(v.actions).toEqual(["Add to plan", "Directions"]);
    expect(v.tableAlert).toBe(false);
  });

  it("a fact from a switched-off source does not show", () => {
    const v = buildPlaceView(fullPlace(), pause(ALL_ON, "gmaps_public", "venue_site"), NOW, { offline: false });
    expect(v.rating).toBeNull();
    expect(v.menu).toBeNull();
    expect(v.hours).toBeNull();
    expect(v.photos.map((p) => p.credit)).toEqual(["Photo: the venue (claimed page)"]);
    expect(v.hero).toMatchObject({ kind: "photo", count: "1 of 1", credit: "Photo: the venue (claimed page)" });
    expect(JSON.stringify(v)).not.toMatch(/Google|4\.4|Masala/);
  });

  it("offline: no open status", () => {
    expect(buildPlaceView(fullPlace(), ALL_ON, NOW, { offline: true }).openLine).toBeNull();
  });

  it("a place record has no room for review text or people", () => {
    const raw = PlaceRecord.parse(fullPlace());
    expect(PlaceRecord.safeParse({ ...raw, reviews: [{ text: "Great" }] }).success).toBe(false);
    expect(PlaceRecord.safeParse({ ...raw, rating: { ...raw.rating, text: "Great" } }).success).toBe(false);
    expect(PlaceRecord.safeParse({ ...raw, photos: [{ url: "https://example.com/x.jpg", source: "instagram_public", alt: "x" }] }).success).toBe(false);
  });
});

describe("the event page", () => {
  it("event: Nairobi day and time, venue, tag, checked time, price and source", () => {
    const v = buildEventView(ev("Benga Thursday", at(11, 21), { ticketState: "few_left" }), ALL_ON, NOW);
    expect(v).toEqual({
      staleLine: null,
      name: "Benga Thursday", when: "Fri 11 Dec · 9pm · Sauti Lounge", venueName: "Sauti Lounge", placeId: "p-sauti",
      tag: "Few left", checked: "Checked today 4pm", price: "KES 1,500", source: "From the ticket seller's page · checked 11 Dec", tickets: true, ticketUrl: null,
    });
  });
  it("an event from a paused source or already started is not shown", () => {
    expect(buildEventView(ev("X", at(11, 21)), pause(ALL_ON, "ticket_seller"), NOW)).toBeNull();
    expect(buildEventView(ev("X", at(11, 17)), ALL_ON, NOW)).toBeNull();
  });
});

describe("events offline", () => {
  it("shows the saved list with its time and no Updated claim", () => {
    const l = buildEventsList({ events: [ev("A", at(12, 20))], registry: ALL_ON, runFinishedAt: at(11, 6), now: NOW, chip: "next14", savedAt: at(11, 17, 12) });
    expect(l.state === "ready" && l.headLine).toBe("Saved at 5:12pm · Fri 11 to Thu 24 Dec");
    expect(l.state === "ready" && l.staleLine).toBeNull();
  });
});

describe("low data", () => {
  it("photos wait for a tap; the banner points to Me", () => {
    expect(showPhoto(false, false)).toBe(true);
    expect(showPhoto(true, false)).toBe(false);
    expect(showPhoto(true, true)).toBe(true);
    expect(LOW_DATA_BANNER).toBe("Low data is on. Photos load when you tap them.");
  });
});

describe("pu1b review fixes", () => {
  it("with the hours source paused, the page makes no open claim", () => {
    const v = buildPlaceView(fullPlace(), pause(ALL_ON, "venue_site"), NOW, { offline: false });
    expect(v.openLine).toBe("Hours not known");
  });
  it("a place whose events are all hidden counts as bare when nothing else is known", () => {
    const p = fullPlace({ photos: [], rating: null, menu: null, eventIds: ["e1"] });
    const events = [ev("e1", at(12, 20))].map((e) => ({ ...e, id: "e1" }));
    const v = buildPlaceView(p, pause(ALL_ON, "ticket_seller"), NOW, { offline: false, events });
    expect(v.eventIds).toEqual([]);
    expect(v.actions).toEqual(["Add to plan", "Directions"]);
    expect(buildPlaceView(p, ALL_ON, NOW, { offline: false, events }).eventIds).toEqual(["e1"]);
  });
  it("the event page warns when the daily run did not finish today", () => {
    const e = ev("Benga Thursday", at(11, 21));
    expect(buildEventView(e, ALL_ON, NOW, "start", at(10, 6))!.staleLine).toBe("Events were last updated yesterday at 6am. Times and prices may have changed.");
    expect(buildEventView(e, ALL_ON, NOW, "start", at(11, 6))!.staleLine).toBeNull();
  });
});

describe("what a Trending list says about its counts", () => {
  it("names the hour and the 7 days, drops \"now\" past 2 hours, and claims no time without one", () => {
    const now = new Date("2026-12-11T15:00:00Z");
    expect(trendingHead("2026-12-11T14:00:00Z", now)).toEqual({ title: "Trending now", line: "Counted today at 5pm, from the last 7 days." });
    expect(trendingHead("2026-12-11T12:00:00Z", now)).toEqual({ title: "Trending", line: "Old counts, from 3pm. Each covers the 7 days before." });
    expect(trendingHead(null, now)).toEqual({ title: "Trending now", line: null });
  });
});

describe("the age said after a place's price", () => {
  it("says nothing within 7 days, the month past it, and 'not checked' when never", () => {
    const now = new Date("2026-12-11T15:00:00Z");
    expect(priceAge("2026-12-05T09:00:00Z", now)).toBe("");
    expect(priceAge("2026-11-20T09:00:00Z", now)).toBe(", as of Nov 2026");
    expect(priceAge(null, now)).toBe(", not checked");
    expect(priceAge(undefined, now)).toBe("");
  });
});

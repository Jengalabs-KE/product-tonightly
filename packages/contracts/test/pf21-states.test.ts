// PF21: the four Today states and "why it's trending", decided from the data's own times and switches.
// All times are Nairobi wall-clock times turned into instants: Nairobi is UTC+3 all year.
import { describe, expect, it } from "vitest";
import { buildTrendFeed, buildTrendWhy, type DataSource } from "../src/data-rules";
import type { TodayResponse, TodayRow } from "../src/discovery";
import { TodayResponse as TodayResponseSchema } from "../src/discovery";
import { buildTodayStates, failedRowTitle } from "../src/today-states";
import { U1_REGISTRY, U1_TRENDS, loadU1 } from "../src/u1-fixture";

/** A Nairobi wall-clock time in December 2026. 11 Dec 2026 is a Friday. */
const at = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 3, mm)).toISOString();
const NOW = new Date(at(11, 18));

const card = (n: number, kind: "place" | "event" = "place") => ({
  kind, id: `00000000-0000-4000-8000-00000000000${n}`, name: `Made-up ${n}`, area: "Karen", category: "bar", startsAt: null, priceFromKes: null, flags: [], match: null, facts: [],
});
const row = (key: TodayRow["key"], cards: ReturnType<typeof card>[] = [], failed = false): TodayRow => ({ key, title: key === "whats_on" ? "What's on" : key, cards, empty: cards.length || failed ? null : "Nothing here.", failed });
const today = (over: Partial<TodayResponse> = {}): TodayResponse => ({
  at: at(11, 17, 40), chip: "tonight", chips: [], advisories: [], usedPosition: false, personal: false,
  rows: [row("trending_near", [card(1), card(2), card(3)]), row("whats_on", [card(4, "event")])],
  trends: { countedAt: at(11, 17), paused: false },
  ...over,
});

describe("Today states", () => {
  it("a row that failed reads as a sentence, whatever its title (pf20)", () => {
    expect(failedRowTitle({ key: "right_now", title: "Open now, or hours not checked" })).toBe("Places open now didn't load.");
    expect(failedRowTitle({ key: "picks", title: "Our picks" })).toBe("Our picks didn't load.");
  });

  it("fresh: says the hour and the source, and nothing else", () => {
    const s = buildTodayStates({ data: today(), now: NOW });
    expect(s.trends).toEqual({ state: "fresh", rowKey: "trending_near", line: "Counted today at 5pm from activity on Plansy." });
    expect(s.errorBanner).toBeNull();
    expect(s.quiet).toBeNull();
    expect(s.rows).toHaveLength(2);
  });

  it("today-stale: over 2 hours old, with the hour and the age; the rows stay", () => {
    const s = buildTodayStates({ data: today({ trends: { countedAt: at(11, 14), paused: false } }), now: NOW });
    expect(s.trends).toMatchObject({ state: "stale", tag: "Counts from 4 hours ago", line: "Counts from 2pm. Trends refresh every hour. From activity on Plansy." });
    expect(s.rows.map((r) => r.key)).toContain("trending_near");
  });

  it("names public mentions only when a shown card has a mention count (the social row)", () => {
    const data = today({ rows: [row("trending_near", [card(1)]), row("social", [card(1)])] });
    expect(buildTodayStates({ data, now: NOW }).trends).toMatchObject({ line: "Counted today at 5pm from activity on Plansy and public mentions." });
    const empty = today({ rows: [row("trending_near", [card(1)]), row("social")] });
    expect(buildTodayStates({ data: empty, now: NOW }).trends).toMatchObject({ line: "Counted today at 5pm from activity on Plansy." });
  });

  it("every trend row with cards is marked old", () => {
    const data = today({ rows: [row("trending_near", [card(1)]), row("social", [card(1)]), row("new_rising"), row("whats_on", [card(4, "event")])], trends: { countedAt: at(11, 14), paused: false } });
    expect(buildTodayStates({ data, now: NOW }).trends).toMatchObject({ rowKey: "trending_near", tagRowKeys: ["trending_near", "social"] });
  });

  it("no area is called quiet while trends are paused", () => {
    const data = today({ rows: [row("trending_near"), row("picks", [card(1)])], trends: { countedAt: null, paused: true } });
    expect(buildTodayStates({ data, now: NOW, areaName: "Karen" }).quiet).toBeNull();
  });

  it("one missed hourly run is not stale", () => {
    expect(buildTodayStates({ data: today({ trends: { countedAt: at(11, 16), paused: false } }), now: NOW }).trends.state).toBe("fresh");
  });

  it("old data says which day", () => {
    const s = buildTodayStates({ data: today({ trends: { countedAt: at(9, 14), paused: false } }), now: NOW });
    expect(s.trends).toMatchObject({ state: "stale", tag: "Counts from 2 days ago", line: expect.stringContaining("Counts from 9 Dec at 2pm.") });
  });

  it("missing data claims nothing: no trends field, no counted time, or no cards", () => {
    for (const data of [today({ trends: undefined }), today({ trends: { countedAt: null, paused: false } }), today({ rows: [row("trending_near")], trends: { countedAt: at(11, 9), paused: false } })]) {
      expect(buildTodayStates({ data, now: NOW }).trends.state).toBe("none");
    }
  });

  it("today-paused: the trend rows are left out and said plainly", () => {
    const data = today({ rows: [row("trending_near"), row("social"), row("whats_on", [card(4, "event")])], trends: { countedAt: null, paused: true } });
    const s = buildTodayStates({ data, now: NOW });
    expect(s.trends).toMatchObject({ state: "paused", rowKey: "trending_near", title: "Trends are paused", action: "See places instead" });
    expect(s.rows.map((r) => r.key)).toEqual(["whats_on"]);
  });

  it("today-error: a banner with the time of what is shown, and no quiet claim", () => {
    const data = today({ rows: [row("trending_near", [card(1)]), row("whats_on", [], true)] });
    const s = buildTodayStates({ data, now: NOW, areaName: "Karen" });
    expect(s.errorBanner).toBe("Some rows didn't load. What you see is from 5:40pm.");
    expect(s.quiet).toBeNull();
    expect(buildTodayStates({ data: today({ rows: [row("whats_on", [], true)] }), now: NOW }).errorBanner).toBe("Today's rows didn't load.");
    expect(buildTodayStates({ data: today(), now: NOW, refreshFailed: true }).errorBanner).toBe("We couldn't refresh. What you see is from 5:40pm.");
  });

  it("today-error: old data on screen says its day", () => {
    const s = buildTodayStates({ data: today({ at: at(10, 21) }), now: NOW, refreshFailed: true });
    expect(s.errorBanner).toBe("We couldn't refresh. What you see is from yesterday at 9pm.");
  });

  it("today-empty: a quiet area hides its empty rows; your own saves do not count", () => {
    const data = today({ rows: [row("trending_near"), row("whats_on"), row("picks", [card(1)]), row("visited", [card(2), card(3), card(4)])] });
    const s = buildTodayStates({ data, now: NOW, areaName: "Karen" });
    expect(s.quiet).toEqual({ title: "Not much listed in Karen for this time", body: "This is what our listings held at 5:40pm.", action: "Show all of Nairobi" });
    expect(s.rows.map((r) => r.key)).toEqual(["picks", "visited"]);
    // Three or more listed is not quiet.
    expect(buildTodayStates({ data: today(), now: NOW, areaName: "Karen" }).quiet).toBeNull();
  });

  it("the whole city keeps each row's own empty line; a phone's area is 'near'", () => {
    const city = buildTodayStates({ data: today({ rows: [row("picks")] }), now: NOW });
    expect(city.quiet).toBeNull();
    expect(city.rows).toHaveLength(1);
    expect(buildTodayStates({ data: today({ rows: [row("picks")] }), now: NOW, areaName: "Karen", near: true }).quiet).toMatchObject({ title: "Not much listed near Karen for this time", action: "Explore places" });
  });

  it("the contract takes a reply with and without the trend run", () => {
    expect(TodayResponseSchema.safeParse(today()).success).toBe(true);
    expect(TodayResponseSchema.safeParse(today({ trends: undefined })).success).toBe(true);
  });
});

describe("why it's trending", () => {
  const why = (over: { placeId?: string; lastRunAt?: string | null; paused?: DataSource["id"][]; savedAt?: string } = {}) =>
    buildTrendWhy({
      trends: U1_TRENDS,
      registry: U1_REGISTRY.map((s) => ({ ...s, state: over.paused?.includes(s.id) ? ("paused" as const) : ("on" as const) })),
      lastRunAt: over.lastRunAt === undefined ? at(11, 17, 40) : over.lastRunAt,
      placeId: over.placeId ?? "u1-stage-nine",
      now: NOW,
      savedAt: over.savedAt,
    });

  it("counts by source, rounded down, Takes exact, with the checked time and seven days", () => {
    const v = why();
    expect(v).toMatchObject({ state: "ready", name: "Stage Nine Bar", stale: false, staleLine: null, checkedLine: "Checked 5:40pm. Numbers are rounded down." });
    if (v.state !== "ready") return;
    expect(v.rows.map((r) => r.count)).toEqual(["70+", "50+", "6"]);
    expect(v.daily.map((d) => d.label)).toEqual(["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]);
    expect(v.chartLabel).toContain("Fri ");
  });

  it("old counts keep their day, and the seven days end on the run, not today", () => {
    const v = why({ lastRunAt: at(9, 14) });
    expect(v).toMatchObject({ state: "ready", stale: true, staleLine: "These counts are from 9 Dec at 2pm. Trends normally refresh every hour.", checkedLine: "Checked 9 Dec at 2pm. Numbers are rounded down." });
    if (v.state === "ready") expect(v.daily.at(-1)!.label).toBe("Wed");
  });

  it("missing data shows no number", () => {
    expect(why({ placeId: "u1-nowhere" })).toMatchObject({ state: "missing", name: null, title: "No trend counts for this place" });
    expect(why({ lastRunAt: null })).toMatchObject({ state: "missing", title: "Trend counts have no check time" });
    expect(why({ placeId: "u1-leaf" })).toMatchObject({ state: "missing", title: "Not trending this week" });
  });

  it("old counts make no claim about this week", () => {
    expect(why({ placeId: "u1-leaf", lastRunAt: at(3, 9) })).toMatchObject({ state: "missing", title: "No fresh trend counts for this place", body: expect.stringContaining("Counted 3 Dec at 9am.") });
  });

  // pf21-c1 minor 3: a copy saved on the phone is as old as the run it holds.
  it("a saved copy of old counts makes no claim about this week either", () => {
    expect(why({ placeId: "u1-leaf", lastRunAt: at(3, 9), savedAt: at(3, 9) })).toMatchObject({ state: "missing", title: "No fresh trend counts for this place", body: expect.stringContaining("Counted 3 Dec at 9am.") });
    expect(why({ placeId: "u1-leaf", lastRunAt: at(11, 17), savedAt: at(11, 17) })).toMatchObject({ title: "Not trending this week" });
  });

  it("an old saved list with nothing on it does not say nothing is trending, and draws no stale line", () => {
    const list = (lastRunAt: string) => buildTrendFeed({ trends: [], registry: U1_REGISTRY.map((s) => ({ ...s, state: "on" as const })), lastRunAt, area: null, now: NOW, savedAt: lastRunAt });
    expect(list(at(3, 9))).toMatchObject({ state: "ready", rows: [], stale: false, staleLine: null });
    expect(list(at(11, 17))).toMatchObject({ state: "none", title: "Nothing trending in Nairobi" });
  });

  it("paused sources give no number", () => {
    const one = why({ paused: ["tiktok_cc"] });
    expect(one).toMatchObject({ state: "ready", pausedNote: "TikTok counts are paused for now and are not shown." });
    if (one.state === "ready") expect(one.rows.map((r) => r.source)).toEqual(["instagram_public", "takes"]);
    expect(why({ paused: ["tiktok_cc", "instagram_public"] })).toEqual({ state: "paused" });
  });

  it("saved counts say when they were saved and make no stale claim", () => {
    const v = why({ lastRunAt: at(11, 9), savedAt: at(11, 9, 10) });
    expect(v).toMatchObject({ state: "ready", stale: false, checkedLine: "Saved at 9:10am. Checked 9am. Numbers are rounded down." });
  });

  it("a time saved on another day says the day", () => {
    expect(why({ lastRunAt: at(9, 9), savedAt: at(9, 9, 10) })).toMatchObject({ checkedLine: "Saved 9 Dec at 9:10am. Checked 9 Dec at 9am. Numbers are rounded down." });
    expect(why({ lastRunAt: at(10, 21), savedAt: at(10, 21) })).toMatchObject({ checkedLine: "Saved yesterday at 9pm. Checked yesterday at 9pm. Numbers are rounded down." });
  });

  it("the shared fixture loads with a failed scenario as an error", async () => {
    expect(await loadU1("error", NOW)).toEqual({ status: "error" });
  });
});

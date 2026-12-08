/**
 * pu2: the Data quality page per source. The pure rules (lib/sourcequality.ts: states, freshness at each
 * limit, coverage by area) and the page rendered with made-up rows. The database side (the two views, who
 * reads them, the read paths of a paused source) is in test/db/sourcequality.test.ts.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  FRESH_LIMIT_HOURS,
  KNOWN_SOURCES,
  ageText,
  areaColumns,
  buildSourceQuality,
  coverageCell,
  freshnessOf,
  limitText,
  pickCity,
  sourceState,
} from "../../src/lib/sourcequality.ts";

(globalThis as { React?: unknown }).React = React;

const NOW = new Date("2026-12-09T12:00:00Z");
const ago = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

describe("the state of a source", () => {
  it("opted out beats paused beats human-only beats on; no row is not set up yet", () => {
    expect(sourceState(null)).toBe("not set up yet");
    expect(sourceState(undefined)).toBe("not set up yet");
    expect(sourceState({ opted_out: true, paused: true, human_only: true })).toBe("opted out");
    expect(sourceState({ opted_out: false, paused: true, human_only: true })).toBe("paused");
    expect(sourceState({ opted_out: false, paused: false, human_only: true })).toBe("human-only");
    expect(sourceState({ opted_out: false, paused: false, human_only: false })).toBe("on");
  });
});

describe("freshness at each limit", () => {
  it("the limits are 8 days for places, 36 hours for events and 3 hours for trend counts", () => {
    expect(FRESH_LIMIT_HOURS).toEqual({ places: 192, events: 36, trends: 3 });
    expect(limitText(192)).toBe("8 days");
    expect(limitText(36)).toBe("36 hours");
    expect(limitText(3)).toBe("3 hours");
    expect(limitText(null)).toBe("none set");
  });

  it.each([
    ["places", 192],
    ["events", 36],
    ["trends", 3],
  ] as const)("%s: exactly at the limit is fresh, a minute past it is stale", (kind, hours) => {
    expect(freshnessOf(kind, ago(hours), "on", NOW)).toMatchObject({ status: "fresh", limitHours: hours });
    expect(freshnessOf(kind, ago(hours - 1), "on", NOW).status).toBe("fresh");
    expect(freshnessOf(kind, ago(hours + 1 / 60), "on", NOW)).toMatchObject({ status: "stale", limitHours: hours });
    expect(freshnessOf(kind, ago(hours * 3), "on", NOW).status).toBe("stale");
  });

  it("nothing stored is never, not stale", () => {
    for (const kind of ["places", "events", "trends"] as const) {
      expect(freshnessOf(kind, null, "on", NOW)).toEqual({ status: "never", ageHours: null, limitHours: FRESH_LIMIT_HOURS[kind] });
      expect(freshnessOf(kind, "", "on", NOW).status).toBe("never");
      expect(freshnessOf(kind, undefined, "human-only", NOW).status).toBe("never");
      expect(freshnessOf(kind, "not a time", "on", NOW).status).toBe("never");
    }
  });

  it("a paused or opted-out source says so, however old its data is or if it never stored any", () => {
    expect(freshnessOf("trends", ago(500), "paused", NOW).status).toBe("paused");
    expect(freshnessOf("trends", null, "paused", NOW).status).toBe("paused");
    expect(freshnessOf("events", ago(500), "opted out", NOW).status).toBe("opted out");
    // The age is still known, so the page can show when the last data came in.
    expect(freshnessOf("trends", ago(500), "paused", NOW).ageHours).toBe(500);
  });

  it("no row is not set up yet; a source with no job limit is never called stale", () => {
    expect(freshnessOf("events", null, "not set up yet", NOW)).toMatchObject({ status: "not set up yet", ageHours: null });
    expect(freshnessOf(null, ago(5000), "on", NOW)).toMatchObject({ status: "no limit", limitHours: null });
    expect(freshnessOf(null, null, "on", NOW).status).toBe("never");
  });

  it("a time in the future (clock skew) is fresh, not negative", () => {
    expect(freshnessOf("trends", new Date(NOW.getTime() + 60_000).toISOString(), "on", NOW)).toMatchObject({ status: "fresh", ageHours: 0 });
  });

  it("ages read as a person says them", () => {
    expect(ageText(null)).toBe("—");
    expect(ageText(0.5)).toBe("30 min");
    expect(ageText(5 + 10 / 60)).toBe("5 h 10 min");
    expect(ageText(96)).toBe("4 days");
  });
});

describe("the 2.14 sources", () => {
  it("name all four groups: sites, Google Maps, TikTok Creative Center and Instagram", () => {
    const keys = KNOWN_SOURCES.map((k) => k.key);
    expect(keys).toEqual(expect.arrayContaining(["google_maps_web", "tiktok_creative_center", "ig:trends", "jsonld:seeds"]));
    expect(new Set(KNOWN_SOURCES.map((k) => k.group))).toEqual(new Set(["sites", "maps", "tiktok", "instagram"]));
    expect(new Set(keys).size).toBe(keys.length);
    expect(KNOWN_SOURCES.find((k) => k.key === "tiktok_creative_center")!.kind).toBe("trends");
    expect(KNOWN_SOURCES.find((k) => k.key === "google_maps_web")!.kind).toBe("places");
  });
});

// By area -----------------------------------------------------------------------------------------------

const CITY = "6f0e2c1a-0000-4000-8000-0000000000c1";
const OTHER_CITY = "6f0e2c1a-0000-4000-8000-0000000000c2";
const AREAS = [
  { city_id: CITY, area_key: "cbd", area_name: "CBD", area_order: 1 },
  { city_id: CITY, area_key: "westlands", area_name: "Westlands", area_order: 2 },
  { city_id: CITY, area_key: "_rest", area_name: "Rest of the Nairobi box", area_order: 32767 },
  { city_id: OTHER_CITY, area_key: "other-a", area_name: "Other A", area_order: 1 },
];
const SID = (i: number) => `6f0e2c1a-0000-4000-8000-00000000010${i}`;
function source(i: number, key: string, name: string, over: Record<string, unknown> = {}) {
  return {
    source_id: SID(i), key, name, type: "site", licence_class: "public_page", risk_tier: 2, schedule: null,
    paused: false, opted_out: false, human_only: false, stored_rows: 0, newest_stored_at: null, runs_recorded: 0,
    last_run_started_at: null, last_run_finished_at: null, ...over,
  };
}

describe("coverage by area per source", () => {
  const sources = [
    source(1, "tiktok_creative_center", "TikTok trends", { stored_rows: 40, newest_stored_at: ago(1) }),
    source(2, "ig:trends", "Instagram trends", { paused: true, stored_rows: 9, newest_stored_at: ago(100) }),
    source(3, "jsonld:seeds", "Venue pages", { stored_rows: 12, newest_stored_at: ago(40), last_run_started_at: ago(41), last_run_finished_at: ago(40.9) }),
    source(4, "overture", "Overture Maps", { type: "dataset", licence_class: "open", stored_rows: 5000, newest_stored_at: ago(24 * 30) }),
    source(5, "staff", "Tonightly checks", { type: "staff", licence_class: "ours" }),
  ];
  const placesBySource = [
    { city_id: CITY, area_key: "cbd", source: "overture", live_places: 35 },
    { city_id: CITY, area_key: "_rest", source: "overture", live_places: 12 },
    { city_id: OTHER_CITY, area_key: "other-a", source: "overture", live_places: 99 },
  ];
  const activityBySource = [
    { city_id: CITY, area_key: "westlands", source: "jsonld:seeds", events: 4, trend_items: 0 },
    { city_id: CITY, area_key: "cbd", source: "tiktok_creative_center", events: 0, trend_items: 7 },
  ];
  const built = buildSourceQuality({ sources, areaRows: AREAS, placesBySource, activityBySource, cityId: CITY, now: NOW });
  const row = (key: string) => [...built.known, ...built.other].find((r) => r.key === key)!;

  it("every 2.14 source has a row, including the ones with no database row", () => {
    expect(built.known.map((r) => r.key)).toEqual(KNOWN_SOURCES.map((k) => k.key));
    for (const k of ["google_maps_web", "ig:trends", "luma:nairobi"]) expect(row(k)).toBeDefined();
    expect(row("google_maps_web")).toMatchObject({ state: "not set up yet", sourceId: null, hasSwitch: false, storedRows: 0, lastDataAt: null });
    expect(row("google_maps_web").freshness.status).toBe("not set up yet");
  });

  it("other sources in the database follow, with no stale limit", () => {
    expect(built.other.map((r) => r.key)).toEqual(["overture", "staff"]);
    expect(row("overture").freshness).toMatchObject({ status: "no limit", limitHours: null });
    expect(row("overture")).toMatchObject({ hasSwitch: true, lastDataAt: ago(24 * 30), storedRows: 5000 });
    expect(row("staff").hasSwitch).toBe(false);
    expect(row("staff").freshness.status).toBe("never");
  });

  it("never stored, paused and stale are told apart", () => {
    expect(row("jsonld:seeds").freshness.status).toBe("stale"); // 40 h against 36
    expect(row("ig:trends")).toMatchObject({ state: "paused" });
    expect(row("ig:trends").freshness.status).toBe("paused"); // 100 h old, but paused, so not stale
    expect(row("tiktok_creative_center").freshness.status).toBe("fresh");
    const never = buildSourceQuality({ sources: [source(1, "tiktok_creative_center", "TikTok trends")], areaRows: AREAS, placesBySource: [], activityBySource: [], cityId: CITY, now: NOW });
    expect(never.known.find((r) => r.key === "tiktok_creative_center")!.freshness.status).toBe("never");
  });

  it("last data received and the last recorded run come only from what the database holds", () => {
    expect(row("jsonld:seeds")).toMatchObject({ lastDataAt: ago(40), lastRunStartedAt: ago(41), lastRunFinishedAt: ago(40.9) });
    expect(row("tiktok_creative_center")).toMatchObject({ lastRunStartedAt: null, lastRunFinishedAt: null });
  });

  it("one count per area row, in order, of the kind the source gives; zero where it has nothing", () => {
    const count = (key: string) => row(key).areas.map((a) => [a.areaKey, a.count]);
    expect(count("overture")).toEqual([["cbd", 35], ["westlands", 0], ["_rest", 12]]);
    expect(count("jsonld:seeds")).toEqual([["cbd", 0], ["westlands", 4], ["_rest", 0]]);
    expect(count("tiktok_creative_center")).toEqual([["cbd", 7], ["westlands", 0], ["_rest", 0]]);
    expect(row("overture").areaTotal).toBe(47);
    // Another city's rows never leak in.
    expect(row("overture").areas.some((a) => a.areaKey === "other-a")).toBe(false);
    // A source with no row at all still has a zero in every area.
    expect(row("google_maps_web").areas.map((a) => a.count)).toEqual([0, 0, 0]);
  });

  it("a cell with zero says none, never NaN or a blank", () => {
    expect(coverageCell(0)).toBe("none");
    expect(coverageCell(null)).toBe("none");
    expect(coverageCell(undefined)).toBe("none");
    expect(coverageCell("x")).toBe("none");
    expect(coverageCell(1234)).toBe((1234).toLocaleString("en-KE"));
  });

  it("area columns follow the by-area page's order for the chosen city", () => {
    expect(areaColumns(AREAS, CITY).map((a) => a.areaKey)).toEqual(["cbd", "westlands", "_rest"]);
    expect(areaColumns([...AREAS].reverse(), CITY).map((a) => a.areaKey)).toEqual(["cbd", "westlands", "_rest"]);
    expect(areaColumns([], CITY)).toEqual([]);
  });

  it("the city is the one asked for, else Nairobi, else the first with area rows", () => {
    const cities = [
      { id: OTHER_CITY, slug: "other", name: "Other" },
      { id: CITY, slug: "nairobi", name: "Nairobi" },
      { id: "6f0e2c1a-0000-4000-8000-0000000000c3", slug: "empty", name: "Empty" },
    ];
    expect(pickCity(cities, AREAS, "other")!.slug).toBe("other");
    expect(pickCity(cities, AREAS, "empty")!.slug).toBe("nairobi"); // no area rows there
    expect(pickCity(cities, AREAS)!.slug).toBe("nairobi");
    expect(pickCity(cities, AREAS.filter((a) => a.city_id === OTHER_CITY))!.slug).toBe("other");
    expect(pickCity(cities, [])).toBeNull();
  });
});

// The page ---------------------------------------------------------------------------------------------

const state = vi.hoisted(() => ({
  roles: ["curator"] as string[],
  overview: { coverage: [], categories: [], sources: [], cities: [] } as Record<string, Record<string, unknown>[]>,
  sq: { sources: [], areas: [] } as Record<string, Record<string, unknown>[]>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  usePathname: () => "/quality/sources",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../../src/server/session.ts", async () => {
  const { canOpen: open } = await import("../../src/lib/roles.ts");
  return {
    requireStaff: async (screen?: string) => {
      if (screen && !open(screen as never, state.roles as never)) throw new Error("NEXT_NOT_FOUND");
      return { userId: "00000000-0000-4000-8000-0000000000a1", firstName: "Test", roles: state.roles, accessToken: "staff-token", aal: "aal2" };
    },
  };
});
vi.mock("../../src/server/data.ts", () => ({
  qualityOverview: async () => state.overview,
  sourceQualityOverview: async () => state.sq,
}));

const { default: SourcePage } = await import("../../app/(console)/quality/sources/page.tsx");
const page = async (sp: Record<string, string | undefined> = {}) => renderToStaticMarkup(await SourcePage({ searchParams: Promise.resolve(sp) }));

const TEN = ["CBD", "Westlands", "Parklands", "Gigiri", "Lavington", "Kileleshwa", "Kilimani", "Karen", "South B/C", "Rest of the Nairobi box"];
const KEYS = ["cbd", "westlands", "parklands", "gigiri", "lavington", "kileleshwa", "kilimani", "karen", "south-b-c", "_rest"];

beforeEach(() => {
  state.roles = ["curator"];
  const t = Date.now();
  const h = (hours: number) => new Date(t - hours * 3_600_000).toISOString();
  state.overview = {
    coverage: KEYS.map((k, i) => ({ city_id: CITY, area_key: k, area_name: TEN[i], area_order: i < 9 ? i + 1 : 32767 })),
    categories: [],
    sources: [
      { city_id: CITY, area_key: "cbd", source: "overture", live_places: 35 },
      { city_id: CITY, area_key: "westlands", source: "overture", live_places: 12 },
    ],
    cities: [{ id: CITY, slug: "nairobi", name: "Nairobi" }],
  };
  state.sq = {
    sources: [
      source(1, "tiktok_creative_center", "TikTok Creative Center trends", { stored_rows: 40, newest_stored_at: h(1) }),
      source(2, "ig:trends", "Instagram trends", { paused: true, stored_rows: 9, newest_stored_at: h(100) }),
      source(3, "jsonld:seeds", "Venue and event pages", { stored_rows: 12, newest_stored_at: h(40), last_run_started_at: h(41), last_run_finished_at: h(40.9) }),
      source(4, "luma:nairobi", "Luma events", {}),
      source(5, "overture", "Overture Maps", { type: "dataset", licence_class: "open", stored_rows: 5000, newest_stored_at: h(24 * 30) }),
      source(6, "staff", "Tonightly checks", { type: "staff", licence_class: "ours" }),
    ],
    areas: [{ city_id: CITY, area_key: "westlands", source: "jsonld:seeds", events: 4, trend_items: 0 }],
  };
});

describe("the Data quality by source page", () => {
  it("a moderator cannot open it", async () => {
    state.roles = ["moderator"];
    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("every 2.14 source shows, including the ones with no row yet", async () => {
    const html = await page();
    const table = html.match(/data-testid="source-quality"[\s\S]*?<\/table>/)![0];
    for (const k of KNOWN_SOURCES) expect(table, k.key).toContain(`data-source="${k.key}"`);
    // google_maps_web has no row: "not set up yet", and no switch form in its row.
    const maps = table.match(/<tr data-source="google_maps_web"[\s\S]*?<\/tr>/)![0];
    expect(maps).toContain("not set up yet");
    expect(maps).not.toContain("<form");
    expect(maps).toContain("no row yet, so no switch");
  });

  it("a source with a row has its switch (source.update): pause when on", async () => {
    const html = await page();
    const row = html.match(/<tr data-source="tiktok_creative_center"[\s\S]*?<\/tr>/)![0];
    expect(row).toContain("<form");
    expect(row).toContain("Pause (its data stops showing)");
    expect(row).toContain("Why (required)");
    expect(row).not.toContain("Turn back on");
  });

  it("turning back on is the founder's: a curator and ops see no way to, the founder does", async () => {
    for (const roles of [["curator"], ["ops"], ["curator", "ops"]]) {
      state.roles = roles;
      const row = (await page()).match(/<tr data-source="ig:trends"[\s\S]*?<\/tr>/)![0];
      expect(row, roles.join()).not.toContain("Turn back on");
      expect(row, roles.join()).not.toContain("<form");
      expect(row, roles.join()).toContain("only the founder turns it back on");
    }
    state.roles = ["founder"];
    const row = (await page()).match(/<tr data-source="ig:trends"[\s\S]*?<\/tr>/)![0];
    expect(row).toContain("Turn back on (founder)");
    expect(row).toContain("<form");
  });

  it("an opted-out source has no switch here, and our own checks have none at all", async () => {
    state.sq.sources = [source(1, "tiktok_creative_center", "TikTok", { opted_out: true }), source(6, "staff", "Tonightly checks", { type: "staff" })];
    const html = await page();
    const tt = html.match(/<tr data-source="tiktok_creative_center"[\s\S]*?<\/tr>/)![0];
    expect(tt).toContain("opted out");
    expect(tt).not.toContain("<form");
    const staff = html.match(/<tr data-source="staff"[\s\S]*?<\/tr>/)![0];
    expect(staff).toContain("our own checks");
    expect(staff).not.toContain("<form");
  });

  it("never stored, paused and stale are told apart", async () => {
    const html = await page();
    const f = (key: string) => html.match(new RegExp(`<tr data-source="${key}"[\\s\\S]*?</tr>`))![0].match(/data-freshness="([^"]+)"/)?.[1];
    expect(f("tiktok_creative_center")).toBe("fresh");
    expect(f("jsonld:seeds")).toBe("stale"); // 40 h old against 36
    expect(f("ig:trends")).toBe("paused"); // 100 h old but paused
    expect(f("luma:nairobi")).toBe("never"); // on, nothing stored
    const stale = html.match(/<tr data-source="jsonld:seeds"[\s\S]*?<\/tr>/)![0];
    expect(stale).toContain("limit 36 hours");
    const never = html.match(/<tr data-source="luma:nairobi"[\s\S]*?<\/tr>/)![0];
    expect(never).toContain('data-cell="last-data"');
    expect(never).toMatch(/last-data"[^>]*>[\s\S]*?never/);
    expect(never).toContain("none recorded");
  });

  it("shows last data received and, where the database has one, the last recorded run", async () => {
    const html = await page();
    const row = html.match(/<tr data-source="jsonld:seeds"[\s\S]*?<\/tr>/)![0];
    expect(row).toMatch(/last-data"[^>]*>[^<]*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/);
    expect(row).toMatch(/last-run"[^>]*>[^<]*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/);
    expect(row).toContain("finished");
    const tt = html.match(/<tr data-source="tiktok_creative_center"[\s\S]*?<\/tr>/)![0];
    expect(tt).toContain("none recorded");
  });

  it("other sources are listed apart, with no stale limit", async () => {
    const html = await page();
    const table = html.match(/data-testid="source-quality-other"[\s\S]*?<\/table>/)![0];
    expect(table).toContain('data-source="overture"');
    expect(table).toContain('data-source="staff"');
    expect(table).toContain('data-freshness="no limit"');
    expect(table).not.toContain('data-freshness="stale"');
  });

  it("coverage by area: a column for each of the ten area rows, 'none' where a source has nothing, never NaN", async () => {
    const html = await page();
    const table = html.match(/data-testid="source-quality-areas"[\s\S]*?<\/table>/)![0];
    for (const name of TEN) expect(table).toContain(name);
    const jsonld = table.match(/<tr data-source="jsonld:seeds"[\s\S]*?<\/tr>/)![0];
    expect(jsonld).toMatch(/data-area="westlands"[^>]*>4</);
    expect(jsonld).toMatch(/data-area="cbd"[^>]*>none</);
    const overture = table.match(/<tr data-source="overture"[\s\S]*?<\/tr>/)![0];
    expect(overture).toMatch(/data-area="cbd"[^>]*>35</);
    expect(overture).toContain("live places");
    expect(jsonld).toContain("live events");
    // An area where nothing at all was found still has its cell.
    expect(overture.match(/data-area=/g)).toHaveLength(10);
    const maps = table.match(/<tr data-source="google_maps_web"[\s\S]*?<\/tr>/)![0];
    expect(maps).toContain("not set up yet");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
    expect(html).not.toContain("undefined");
  });

  it("links to the by-area page and back, and says what the numbers mean", async () => {
    const html = await page();
    expect(html).toContain('href="/quality"');
    expect(html).toContain('href="/sources"');
    expect(html).toContain("8 days");
    expect(html).toContain("36 hours");
    expect(html).toContain("3 hours");
  });

  it("with no area rows yet: a message and the source table still shows", async () => {
    state.overview = { coverage: [], categories: [], sources: [], cities: [] };
    const html = await page();
    expect(html).toContain('data-testid="source-quality-no-areas"');
    expect(html).toContain('data-testid="source-quality"');
  });
});

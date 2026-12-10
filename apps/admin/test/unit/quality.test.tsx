/**
 * ps2011: the Data quality page by area and the 100-place hand check. Pure rules (lib/handcheck.ts)
 * and the page rendered with made-up rows. The database side (views, draw, record, rights, the
 * source breaker) is in test/db/quality.test.ts.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  allocate,
  describeTally,
  founderCount,
  founderPicks,
  placePasses,
  shareOf,
  tally,
  tallyByArea,
  type AreaSupply,
} from "../../src/lib/handcheck.ts";
import { adminActions } from "../../src/contract/admin.ts";

(globalThis as { React?: unknown }).React = React;

const TEN = ["CBD", "Westlands", "Parklands", "Gigiri", "Lavington", "Kileleshwa", "Kilimani", "Karen", "South B/C", "Rest of the Nairobi box"];
const supply = (counts: number[]): AreaSupply[] => counts.map((available, i) => ({ areaKey: `a${i}`, areaName: TEN[i]!, available }));

describe("the draw shares 100 places across the ten area rows", () => {
  it("ten each when every area has enough", () => {
    const a = allocate(supply([50, 50, 50, 50, 50, 50, 50, 50, 50, 500]));
    expect(a.shares.map((s) => s.quota)).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
    expect(a).toMatchObject({ drawn: 100, short: false, shortAreas: [], equalShare: 10 });
  });

  it("a short area gives its share to the others, equally", () => {
    const a = allocate(supply([2, 0, 50, 50, 50, 50, 50, 50, 50, 500]));
    const q = a.shares.map((s) => s.quota);
    expect(q[0]).toBe(2);
    expect(q[1]).toBe(0);
    expect(q.reduce((s, n) => s + n, 0)).toBe(100);
    // 98 over the eight others: 12 each, the two left over go to the first rows.
    expect(q.slice(2)).toEqual([13, 13, 12, 12, 12, 12, 12, 12]);
    expect(a.shortAreas).toEqual(["CBD", "Westlands"]);
    expect(a.short).toBe(false);
  });

  it("never draws more than an area has, even after sharing out", () => {
    const a = allocate(supply([3, 4, 5, 6, 7, 8, 9, 10, 11, 200]));
    for (const s of a.shares) expect(s.quota).toBeLessThanOrEqual(s.available);
    expect(a.drawn).toBe(100);
    expect(a.shares[9]!.quota).toBe(100 - (3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11));
  });

  it("fewer than 100 in all: draws every one and says so", () => {
    const a = allocate(supply([5, 5, 5, 5, 5, 5, 5, 5, 5, 5]));
    expect(a.drawn).toBe(50);
    expect(a.short).toBe(true);
    expect(a.shares.every((s) => s.quota === 5)).toBe(true);
  });

  it("nothing to draw: zero, not an error", () => {
    expect(allocate(supply([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))).toMatchObject({ drawn: 0, short: true });
    expect(allocate([], 100)).toMatchObject({ drawn: 0, short: true, equalShare: 0 });
  });

  it("an odd remainder goes one by one in row order", () => {
    expect(allocate(supply([100, 100, 100]), 10).shares.map((s) => s.quota)).toEqual([4, 3, 3]);
    expect(allocate(supply([100, 100, 100]), 2).shares.map((s) => s.quota)).toEqual([1, 1, 0]);
  });

  it("the founder's share is one in five, spread round-robin across areas", () => {
    expect(founderCount(100)).toBe(20);
    expect(founderCount(50)).toBe(10);
    expect(founderCount(3)).toBe(1);
    const items = allocate(supply([50, 50, 50, 50, 50, 50, 50, 50, 50, 50])).shares.flatMap((s, ai) =>
      Array.from({ length: s.quota }, (_, k) => ({ areaKey: s.areaKey, areaOrder: ai, position: ai * 10 + k + 1 })),
    );
    const picks = founderPicks(items);
    expect(picks).toHaveLength(20);
    const perArea = new Map<string, number>();
    for (const p of picks) perArea.set(p.areaKey, (perArea.get(p.areaKey) ?? 0) + 1);
    expect([...perArea.values()]).toEqual(Array(10).fill(2));
  });
});

describe("the pass rule and the rates", () => {
  const yes = { is_open: true, right_spot: true, right_category: true, hours_right: true };
  const unchecked = { is_open: null, right_spot: null, right_category: null, hours_right: null };

  it("a place passes only when all four answers are yes", () => {
    expect(placePasses(yes)).toBe(true);
    for (const k of Object.keys(yes) as (keyof typeof yes)[]) expect(placePasses({ ...yes, [k]: false })).toBe(false);
    expect(placePasses(unchecked)).toBeNull();
    expect(placePasses({ ...yes, hours_right: null })).toBeNull();
  });

  it("9 in 10 is the mark; any unchecked place makes it provisional", () => {
    const nine = [...Array(9).fill(yes), { ...yes, is_open: false }];
    expect(tally(nine)).toMatchObject({ total: 10, checked: 10, passed: 9, rate: 0.9, meetsMark: true, provisional: false });
    const eight = [...Array(8).fill(yes), { ...yes, right_spot: false }, { ...yes, hours_right: false }];
    expect(tally(eight)).toMatchObject({ rate: 0.8, meetsMark: false, provisional: false });
    const open = [...Array(9).fill(yes), unchecked];
    expect(tally(open)).toMatchObject({ checked: 9, passed: 9, unchecked: 1, rate: 1, meetsMark: false, provisional: true });
    expect(describeTally(tally(open))).toBe("9 of 9 pass (100%), provisional: 1 unchecked");
    expect(describeTally(tally(nine))).toBe("9 of 10 pass (90%), meets the 9 in 10 mark");
    expect(describeTally(tally(eight))).toBe("8 of 10 pass (80%), below the 9 in 10 mark");
    expect(tally([])).toMatchObject({ rate: null, meetsMark: false, provisional: false });
    expect(describeTally(tally([]))).toBe("none drawn");
    expect(describeTally(tally([unchecked]))).toBe("none checked yet");
  });

  it("per area and overall", () => {
    const at = (areaKey: string, areaOrder: number, a: typeof yes | typeof unchecked) => ({ ...a, areaKey, areaName: areaKey.toUpperCase(), areaOrder });
    const r = tallyByArea([at("b", 2, yes), at("a", 1, yes), at("a", 1, { ...yes, is_open: false }), at("b", 2, unchecked)]);
    expect(r.areas.map((x) => [x.areaKey, x.passed, x.checked, x.provisional])).toEqual([
      ["a", 1, 2, false],
      ["b", 1, 1, true],
    ]);
    expect(r.overall).toMatchObject({ total: 4, checked: 3, passed: 2, provisional: true });
  });

  it("shares never divide by zero", () => {
    expect(shareOf(0, 0)).toBe("none");
    expect(shareOf(5, null)).toBe("none");
    expect(shareOf(0, 10)).toBe("0%");
    expect(shareOf(3, 4)).toBe("75%");
  });

  it("the record action needs all four answers", () => {
    const rec = adminActions["handCheck.record"].input;
    const id = "6f0e2c1a-0000-4000-8000-0000000000d1";
    expect(rec.safeParse({ itemId: id, isOpen: true, rightSpot: true, rightCategory: true, hoursRight: false }).success).toBe(true);
    expect(rec.safeParse({ itemId: id, isOpen: true, rightSpot: true, rightCategory: true }).success).toBe(false);
    expect(adminActions["handCheck.draw"].input.safeParse({ size: 0 }).success).toBe(false);
    expect(adminActions["handCheck.draw"].input.safeParse({ size: 100 }).success).toBe(true);
    expect(adminActions["handCheck.draw"].roles).toEqual(["curator", "ops", "founder"]);
    expect(adminActions["handCheck.record"].roles).toEqual(["curator", "ops", "founder"]);
  });
});

// The page ---------------------------------------------------------------------------------------

const state = vi.hoisted(() => ({
  roles: ["curator"] as string[],
  overview: { coverage: [], categories: [], sources: [], cities: [] } as Record<string, Record<string, unknown>[]>,
  hc: { runs: [], run: null, items: [], places: {} } as { runs: Record<string, unknown>[]; run: Record<string, unknown> | null; items: Record<string, unknown>[]; places: Record<string, Record<string, unknown>> },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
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
  handCheck: async () => state.hc,
}));

const { default: QualityPage } = await import("../../app/(console)/quality/page.tsx");
const page = async () => renderToStaticMarkup(await QualityPage({ searchParams: Promise.resolve({}) }));

const CITY = "6f0e2c1a-0000-4000-8000-0000000000c1";
const KEYS = ["cbd", "westlands", "parklands", "gigiri", "lavington", "kileleshwa", "kilimani", "karen", "south-b-c", "_rest"];
function coverageRow(i: number, over: Record<string, unknown> = {}) {
  return {
    city_id: CITY, area_key: KEYS[i], area_name: TEN[i], area_order: i < 9 ? i + 1 : 32767, area_id: null,
    live_places: 40, going_out: 30, everyday: 10, with_hours: 20, with_contact: 30, with_price: 5, with_photos: 10, going_out_categories: 6,
    checked_90d: 4, stale_60d: 1, status_unverified: 2, drawable: 30, events_next_14d: 3, events_not_rechecked: 1,
    events_past_start: 2, takes_over_90d: 1, photos_over_90d: 4, ...over,
  };
}

beforeEach(() => {
  state.roles = ["curator"];
  // Karen has no places at all: zeros, never a divide error or a missing row.
  const coverage = KEYS.map((_, i) =>
    i === 7
      ? coverageRow(i, { live_places: 0, going_out: 0, everyday: 0, with_hours: 0, with_contact: 0, with_price: 0, with_photos: 0, going_out_categories: 0, checked_90d: 0, stale_60d: 0, status_unverified: 0, drawable: 0, events_next_14d: 0, events_not_rechecked: 0, events_past_start: 0, takes_over_90d: 0, photos_over_90d: 0 })
      : coverageRow(i),
  );
  const cats = [["food", "Food", 1, false], ["drinks", "Drinks", 2, false], ["other", "Everyday", 11, true]] as const;
  state.overview = {
    coverage,
    categories: KEYS.flatMap((k) => cats.map(([category, category_name, category_order, everyday]) => ({ city_id: CITY, area_key: k, category, category_name, category_order, everyday, live_places: k === "karen" ? 0 : 7 }))),
    sources: [
      { city_id: CITY, area_key: "cbd", source: "overture", live_places: 35 },
      { city_id: CITY, area_key: "cbd", source: "osm", live_places: 12 },
      { city_id: CITY, area_key: "westlands", source: "venue_claim", live_places: 2 },
    ],
    cities: [{ id: CITY, slug: "nairobi", name: "Nairobi" }],
  };
  state.hc = { runs: [], run: null, items: [], places: {} };
});

describe("the Data quality page", () => {
  it("a moderator cannot open it", async () => {
    state.roles = ["moderator"];
    await expect(page()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows every area row with hours, phone or website, photos, categories and events in the next 14 days", async () => {
    const html = await page();
    for (const name of TEN) expect(html).toContain(name);
    expect(html).toContain("Phone or website");
    expect(html).toContain("Photos");
    expect(html).toContain("Events next 14 days");
    expect(html).toContain("Categories (of 2)");
    const cbd = html.match(/<tr data-area="cbd">([\s\S]*?)<\/tr>/)![1]!;
    // hours 20/40, contact 30/40, photos 10/40, 6 categories, 3 events in 14 days
    expect(cbd).toContain(">50%<");
    expect(cbd).toContain(">75%<");
    expect(cbd).toContain(">25%<");
    expect(cbd).toMatch(/>6<[\s\S]*>3</);
  });

  it("an area with no places shows none and zeros, not NaN or a missing row", async () => {
    const html = await page();
    const karen = html.match(/<tr data-area="karen">([\s\S]*?)<\/tr>/)![1]!;
    expect(karen).toContain("none");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
  });

  it("shows items past their maximum age, categories with Everyday apart, and a table by source", async () => {
    const html = await page();
    expect(html).toContain("Events started, still live");
    expect(html).toContain("Takes over 90 days");
    expect(html).toContain("Photos over 90 days");
    expect(html).toContain("Everyday (not going out)");
    expect(html).toContain('data-testid="quality-sources"');
    expect(html).toContain("Overture");
    expect(html).toContain("OpenStreetMap");
    expect(html).toContain("Venue claims");
  });

  it("before any draw: the draw button and how the next draw is shared", async () => {
    const html = await page();
    expect(html).toContain('data-testid="hand-check-none"');
    expect(html).toContain("Draw 100 places");
    // Karen has none drawable: the other nine take its share.
    expect(html).toContain("Too few in Karen");
  });

  it("a run in progress is provisional, with a pass mark per area and overall", async () => {
    const yes = { is_open: true, right_spot: true, right_category: true, hours_right: true, passed: true, checked_at: "2026-12-08T10:00:00Z" };
    const none = { is_open: null, right_spot: null, right_category: null, hours_right: null, passed: null, checked_at: null };
    const item = (i: number, area: number, a: Record<string, unknown>, founder = false) => ({
      id: `6f0e2c1a-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`, run_id: "r1", place_id: `6f0e2c1a-0000-4000-8000-0000000002${String(i).padStart(2, "0")}`,
      area_key: KEYS[area], area_name: TEN[area], area_order: area, position: i, founder_pick: founder, note: null, checked_by: null, ...a,
    });
    state.hc = {
      runs: [{ id: "r1", target: 100, drawn: 3, founder_picks: 1, shares: [], drawn_at: "2026-12-08T09:00:00Z" }],
      run: { id: "r1", target: 100, drawn: 3, founder_picks: 1, shares: [], drawn_at: "2026-12-08T09:00:00Z" },
      items: [item(1, 0, yes, true), item(2, 0, { ...yes, is_open: false, passed: false }), item(3, 1, none)],
      places: { "6f0e2c1a-0000-4000-8000-000000000201": { id: "x", name: "Test Bar One", category: "drinks", address: "Test Road" } },
    };
    const html = await page();
    expect(html).toContain("1 of 2 pass (50%), provisional: 1 unchecked");
    expect(html).toContain("fewer than 100");
    const areas = html.match(/data-testid="hand-check-areas"[\s\S]*?<\/table>/)![0];
    expect(areas).toMatch(/data-area="cbd"[\s\S]*?50%[\s\S]*?below/);
    expect(areas).toMatch(/data-area="westlands"[\s\S]*?none checked[\s\S]*?provisional/);
    expect(areas).toMatch(/data-area="overall"[\s\S]*?provisional/);
    expect(html).toContain("Test Bar One");
    expect(html).toContain("<strong>Founder</strong>");
    expect(html).toContain('data-result="fail"');
    expect(html).toContain('data-result="unchecked"');
  });
});

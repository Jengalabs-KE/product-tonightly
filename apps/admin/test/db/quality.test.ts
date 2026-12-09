/**
 * ps2011: the Data quality views by area, and the 100-place hand check (draw, record, rights, and
 * the source breaker left alone). Runs in one rolled-back transaction (harness.ts), with a made-up
 * test city so the counts do not depend on what else is in the shared database.
 */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { allocate } from "../../src/lib/handcheck.ts";
import { Db, codeOf, expectOk } from "./harness.ts";

const db = new Db();
beforeAll(() => db.open());
afterAll(() => db.close());
beforeEach(() => db.savepoint());
afterEach(() => db.rollbackTo());

const NINE = ["cbd", "westlands", "parklands", "gigiri", "lavington", "kileleshwa", "kilimani", "karen", "south-b-c"];

interface TestCity {
  city: string;
  areaA: string;
  areaB: string;
  ward: string;
  places: Record<string, string>;
}

async function vendorKey(): Promise<string> {
  return (await db.one<{ key: string }>(`select key from public.sources where id = $1`, [db.world.vendor])).key;
}

/** A place in the test city, written as the test vendor's loader would. */
async function placeIn(city: string, area: string | null, name: string, category: string, extra: { listing?: string; status?: string; hours?: unknown; phone?: string; sourceIds?: Record<string, string> } = {}) {
  await db.q(`select set_config('tonightly.source', $1, true)`, [await vendorKey()]);
  const row = await db.one<{ id: string }>(
    `insert into public.places (name, category, location, listing_status, status, city_id, area_id, hours, phone, source_ids)
     values ($1, $2, extensions.st_setsrid(extensions.st_makepoint(10.5, 10.5), 4326)::extensions.geography, $3, $4, $5, $6, $7, $8, $9)
     returning id`,
    [name, category, extra.listing ?? "live", extra.status ?? "open", city, area, extra.hours === undefined ? null : JSON.stringify(extra.hours), extra.phone ?? null, JSON.stringify(extra.sourceIds ?? {})],
  );
  await db.q(`select set_config('tonightly.source', '', true)`);
  return row.id;
}

/**
 * Test City: launch areas A (priority 1) and B (priority 2, no places), and one open-data ward W.
 * A: food (hours, photo), drinks (phone), nightlife; an Everyday shop; a hidden bar; a club closed for good.
 * W: a café. No area at all: a gallery. Both count under "rest of the box".
 */
async function testCity(): Promise<TestCity> {
  const slug = `qa-test-${randomUUID().slice(0, 8)}`;
  const city = (
    await db.one<{ id: string }>(`insert into public.cities (slug, name, country, time_zone, currency) values ($1, 'Testville', 'KE', 'Africa/Nairobi', 'KES') returning id`, [slug])
  ).id;
  const area = async (s: string, name: string, status: string, priority: number) =>
    (await db.one<{ id: string }>(`insert into public.areas (city_id, slug, name, status, priority) values ($1, $2, $3, $4, $5) returning id`, [city, s, name, status, priority])).id;
  const areaA = await area("test-a", "Test Area A", "draft", 1);
  const areaB = await area("test-b", "Test Area B", "draft", 2);
  const ward = await area("test-ward", "Test Ward", "open_data", 10);
  const places: Record<string, string> = {
    food: await placeIn(city, areaA, "Test Grill (fixture)", "food", { hours: { "0": ["09:00-17:00"] }, sourceIds: { overture: `qa-${randomUUID()}` } }),
    drinks: await placeIn(city, areaA, "Test Bar (fixture)", "drinks", { phone: "+254700000000" }),
    nightlife: await placeIn(city, areaA, "Test Club (fixture)", "nightlife"),
    shop: await placeIn(city, areaA, "Test Shop (fixture)", "other"),
    hidden: await placeIn(city, areaA, "Test Hidden Bar (fixture)", "drinks", { listing: "hidden" }),
    closed: await placeIn(city, areaA, "Test Closed Club (fixture)", "nightlife", { status: "closed_permanently" }),
    cafe: await placeIn(city, ward, "Test Café (fixture)", "food"),
    gallery: await placeIn(city, null, "Test Gallery (fixture)", "culture"),
  };
  // Photos: one new, one older than 90 days, both on the grill.
  await db.q(`insert into public.place_photos (place_id, outside_url, origin, source_id) values ($1, 'https://photos.example.test/1.jpg', 'link_only', $2)`, [places.food, db.world.vendor]);
  await db.q(`insert into public.place_photos (place_id, outside_url, origin, source_id, created_at) values ($1, 'https://photos.example.test/2.jpg', 'link_only', $2, now() - interval '100 days')`, [places.food, db.world.vendor]);
  // Events: in 5 days and in 20 days at the grill; started 2 hours ago and still live at the bar; one with no place (rest of the box).
  const ev = (place: string | null, startsIn: string, venue: string | null = null) =>
    db.q(`insert into public.events (title, category, starts_at, place_id, venue_text, listing_status, label, status, city_id)
          values ('Test night (fixture)', 'nightlife', now() + $2::interval, $1, $3, 'live', 'found', 'scheduled', $4)`, [place, startsIn, venue, city]);
  await ev(places.food!, "5 days");
  await ev(places.food!, "20 days");
  await ev(places.drinks!, "-2 hours");
  await ev(null, "3 days", "Test open ground (fixture)");
  // Takes: one older than 90 days, one fresh, both on the bar.
  for (const age of ["120 days", "1 day"]) {
    const t = await db.one<{ id: string }>(`insert into public.takes (place_id, author_id, overall, body, status) values ($1, $2, 4, 'Made-up Take', 'live') returning id`, [places.drinks, db.world.users.member]);
    await db.q(`update public.takes set created_at = now() - $2::interval where id = $1`, [t.id, age]);
  }
  return { city, areaA, areaB, ward, places };
}

type Cov = Record<string, number | string | null>;
async function coverage(city: string, who: "curator" | "ops" | "founder" = "curator"): Promise<Record<string, Cov>> {
  const rows = await db.asUser<Cov>(who, `select * from public.admin_quality_coverage where city_id = $1 order by area_order`, [city]);
  return Object.fromEntries(rows.map((r) => [String(r.area_key), Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v]))]));
}

describe("coverage by area", () => {
  it("Nairobi has ten rows: the nine launch areas and the rest of the box", async () => {
    const rows = await db.asUser<{ area_key: string; area_name: string }>("curator", `select area_key, area_name from public.admin_quality_coverage where city_id = $1 order by area_order`, [db.world.nairobi]);
    expect(rows.map((r) => r.area_key)).toEqual([...NINE, "_rest"]);
    expect(rows[9]!.area_name).toBe("Rest of the Nairobi box");
  });

  it("counts hours, contact, photos, categories, events in 14 days and items past their age, per area", async () => {
    const tc = await testCity();
    const c = await coverage(tc.city);
    expect(Object.keys(c)).toEqual(["test-a", "test-b", "_rest"]);
    expect(c["test-a"]).toMatchObject({
      live_places: 5, going_out: 4, everyday: 1, with_hours: 1, with_contact: 1, with_photos: 1, going_out_categories: 3,
      drawable: 3, events_next_14d: 1, events_past_start: 1, takes_over_90d: 1, photos_over_90d: 1,
    });
    expect(c["_rest"]).toMatchObject({ live_places: 2, going_out: 2, drawable: 2, events_next_14d: 1 });
  });

  it("an area with no places is a row of zeros, not a missing row", async () => {
    const tc = await testCity();
    const b = (await coverage(tc.city))["test-b"]!;
    for (const [k, v] of Object.entries(b)) if (!["city_id", "area_key", "area_name", "area_order", "area_id"].includes(k)) expect(v, k).toBe(0);
  });

  it("live places by category, with Everyday flagged apart", async () => {
    const tc = await testCity();
    const rows = await db.asUser<{ area_key: string; category: string; everyday: boolean; live_places: string }>(
      "curator", `select area_key, category, everyday, live_places from public.admin_quality_area_categories where city_id = $1`, [tc.city]);
    const at = (a: string, cat: string) => rows.find((r) => r.area_key === a && r.category === cat);
    expect(Number(at("test-a", "drinks")!.live_places)).toBe(1);
    expect(Number(at("test-a", "nightlife")!.live_places)).toBe(2);
    expect(at("test-a", "other")).toMatchObject({ everyday: true });
    expect(Number(at("test-a", "other")!.live_places)).toBe(1);
    expect(Number(at("test-b", "food")!.live_places)).toBe(0);
    // Every top-level category (the ten and Everyday) has a row in every area, zeros included.
    expect(rows.filter((r) => r.area_key === "test-b").length).toBeGreaterThanOrEqual(11);
    expect(rows.filter((r) => r.area_key === "test-b").length).toBe(rows.filter((r) => r.area_key === "test-a").length);
  });

  it("live places by source", async () => {
    const tc = await testCity();
    const rows = await db.asUser<{ area_key: string; source: string; live_places: string }>(
      "curator", `select area_key, source, live_places from public.admin_quality_area_sources where city_id = $1`, [tc.city]);
    const at = (a: string, s: string) => Number(rows.find((r) => r.area_key === a && r.source === s)?.live_places ?? 0);
    expect(at("test-a", "overture")).toBe(1);
    expect(at("test-a", await vendorKey())).toBe(5);
    expect(at("_rest", await vendorKey())).toBe(2);
  });
});

describe("the hand check", () => {
  it("draws going-out places spread across areas by the shared rule; fewer than asked draws them all and says so", async () => {
    const tc = await testCity();
    const r = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    expect(r).toMatchObject({ target: 100, drawn: 5, short: true, founderPicks: 1 });
    const items = await db.q<{ place_id: string; area_key: string; founder_pick: boolean }>(`select place_id, area_key, founder_pick from public.hand_check_items where run_id = $1`, [r.runId]);
    expect(items.map((i) => i.place_id).sort()).toEqual([tc.places.food, tc.places.drinks, tc.places.nightlife, tc.places.cafe, tc.places.gallery].sort());
    expect(items.filter((i) => i.founder_pick)).toHaveLength(1);
    const shares = r.shares as { area_key: string; quota: number; available: number }[];
    expect(shares.map((s) => [s.area_key, s.available, s.quota])).toEqual([["test-a", 3, 3], ["test-b", 0, 0], ["_rest", 2, 2]]);
  });

  it("the database shares a draw out the same way as the page's rule", async () => {
    const tc = await testCity();
    const r = expectOk(await db.act("ops", "handCheck.draw", { cityId: tc.city, size: 4 }));
    const shares = r.shares as { area_key: string; area_name: string; quota: number; available: number }[];
    const ts = allocate(shares.map((s) => ({ areaKey: s.area_key, areaName: s.area_name, available: s.available })), 4);
    expect(shares.map((s) => s.quota)).toEqual(ts.shares.map((s) => s.quota));
    expect(shares.map((s) => s.quota)).toEqual([2, 0, 2]);
    const per = await db.q<{ area_key: string; n: string }>(`select area_key, count(*) as n from public.hand_check_items where run_id = $1 group by 1`, [r.runId]);
    expect(Object.fromEntries(per.map((p) => [p.area_key, Number(p.n)]))).toEqual({ "test-a": 2, _rest: 2 });
  });

  it("Nairobi: 100 places (or all there are), ten rows, the founder's 20 spread across areas", async () => {
    const r = expectOk(await db.act("founder", "handCheck.draw", { size: 100 }));
    const shares = r.shares as { area_key: string; area_name: string; quota: number; available: number }[];
    expect(shares.map((s) => s.area_key)).toEqual([...NINE, "_rest"]);
    const ts = allocate(shares.map((s) => ({ areaKey: s.area_key, areaName: s.area_name, available: s.available })), 100);
    expect(shares.map((s) => s.quota)).toEqual(ts.shares.map((s) => s.quota));
    expect(r.drawn).toBe(ts.drawn);
    expect(r.founderPicks).toBe(Math.ceil(ts.drawn / 5));
    const founder = await db.q<{ area_key: string; n: string }>(`select area_key, count(*) as n from public.hand_check_items where run_id = $1 and founder_pick group by 1`, [r.runId]);
    // Round-robin: the first place of every area with places comes before any area's second.
    const areasWithPlaces = shares.filter((s) => s.quota > 0).length;
    expect(founder).toHaveLength(Math.min(Number(r.founderPicks), areasWithPlaces));  });

  it("records four answers; a place passes only when all four are yes; all four are needed", async () => {
    const tc = await testCity();
    const r = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    const [a, b] = await db.q<{ id: string }>(`select id from public.hand_check_items where run_id = $1 order by position`, [r.runId]);
    expect(expectOk(await db.act("curator", "handCheck.record", { itemId: a!.id, isOpen: true, rightSpot: true, rightCategory: true, hoursRight: true }))).toMatchObject({ passed: true });
    expect(expectOk(await db.act("ops", "handCheck.record", { itemId: b!.id, isOpen: true, rightSpot: true, rightCategory: false, hoursRight: true, note: "It is a shop" }))).toMatchObject({ passed: false });
    expect(codeOf(await db.act("curator", "handCheck.record", { itemId: b!.id, isOpen: true, rightSpot: true, rightCategory: true }))).toBe("invalid");
    expect(codeOf(await db.act("curator", "handCheck.record", { itemId: randomUUID(), isOpen: true, rightSpot: true, rightCategory: true, hoursRight: true }))).toBe("not_found");
    const rows = await db.q<{ id: string; passed: boolean; checked_by: string }>(`select id, passed, checked_by from public.hand_check_items where id = any($1)`, [[a!.id, b!.id]]);
    expect(rows.find((x) => x.id === a!.id)).toMatchObject({ passed: true, checked_by: db.world.users.curator });
    expect(rows.find((x) => x.id === b!.id)).toMatchObject({ passed: false, checked_by: db.world.users.ops });
    expect(await db.audit("admin.hand_check.record", b!.id)).toHaveLength(1);
    expect(await db.audit("admin.hand_check.draw", String(r.runId))).toHaveLength(1);
  });

  it("a new draw never overwrites an earlier run's places or answers", async () => {
    const tc = await testCity();
    const r1 = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    const first = await db.one<{ id: string }>(`select id from public.hand_check_items where run_id = $1 order by position limit 1`, [r1.runId]);
    expectOk(await db.act("curator", "handCheck.record", { itemId: first.id, isOpen: false, rightSpot: true, rightCategory: true, hoursRight: true }));
    const before = await db.q(`select id, place_id, is_open, right_spot, right_category, hours_right, passed, founder_pick from public.hand_check_items where run_id = $1 order by id`, [r1.runId]);
    const r2 = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    expect(r2.runId).not.toBe(r1.runId);
    expect(await db.q(`select id, place_id, is_open, right_spot, right_category, hours_right, passed, founder_pick from public.hand_check_items where run_id = $1 order by id`, [r1.runId])).toEqual(before);
    expect(Number((await db.one<{ n: string }>(`select count(*) as n from public.hand_check_items where run_id = $1 and checked_at is not null`, [r2.runId])).n)).toBe(0);
  });

  it("an unknown city or a sample size out of range is refused", async () => {
    expect(codeOf(await db.act("curator", "handCheck.draw", { cityId: randomUUID(), size: 100 }))).toBe("not_found");
    expect(codeOf(await db.act("curator", "handCheck.draw", { size: 0 }))).toBe("invalid");
  });
});

describe("rights", () => {
  it("curator, ops and founder can draw and record; a moderator, a member and a suspended curator cannot", async () => {
    const tc = await testCity();
    for (const who of ["moderator", "member", "suspended"] as const) {
      expect(codeOf(await db.act(who, "handCheck.draw", { cityId: tc.city, size: 100 })), who).toBe("forbidden");
    }
    const r = expectOk(await db.act("founder", "handCheck.draw", { cityId: tc.city, size: 100 }));
    const item = await db.one<{ id: string }>(`select id from public.hand_check_items where run_id = $1 limit 1`, [r.runId]);
    for (const who of ["moderator", "member", "suspended"] as const) {
      expect(codeOf(await db.act(who, "handCheck.record", { itemId: item.id, isOpen: true, rightSpot: true, rightCategory: true, hoursRight: true })), who).toBe("forbidden");
    }
  });

  it("only curator, ops and founder read the views and the hand check; not a moderator, a member or a suspended account", async () => {
    const tc = await testCity();
    expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    const reads = [
      `select 1 from public.admin_quality_coverage where city_id = '${tc.city}'`,
      `select 1 from public.admin_quality_area_categories where city_id = '${tc.city}'`,
      `select 1 from public.admin_quality_area_sources where city_id = '${tc.city}'`,
      `select 1 from public.hand_check_runs where city_id = '${tc.city}'`,
      `select 1 from public.hand_check_items i join public.hand_check_runs r on r.id = i.run_id where r.city_id = '${tc.city}'`,
    ];
    for (const sql of reads) {
      for (const who of ["curator", "ops", "founder"] as const) expect((await db.asUser(who, sql)).length, `${who}: ${sql}`).toBeGreaterThan(0);
      for (const who of ["moderator", "member", "suspended"] as const) expect(await db.asUser(who, sql), `${who}: ${sql}`).toEqual([]);
    }
  });

  it("with the second factor required, an aal1 token reads nothing and an aal2 token reads", async () => {
    const tc = await testCity();
    expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    await db.q(`update public.app_config set value = 'true' where scope = 'global' and key = 'admin.require_aal2'`);
    for (const sql of [`select 1 from public.admin_quality_coverage where city_id = '${tc.city}'`, `select 1 from public.hand_check_runs where city_id = '${tc.city}'`]) {
      expect(await db.asUser("curator", sql, [], "aal1", "https://auth.example.test")).toEqual([]);
      expect((await db.asUser("curator", sql, [], "aal2", "https://auth.example.test")).length).toBeGreaterThan(0);
    }
  });

  it("signed-in users cannot write the hand-check tables or call the actions directly", async () => {
    const tc = await testCity();
    const r = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    await expect(db.asUser("founder", `update public.hand_check_items set is_open = true, right_spot = true, right_category = true, hours_right = true, checked_at = now() where run_id = $1`, [r.runId]))
      .rejects.toThrow(/permission denied/);
    await expect(db.asUser("founder", `select private.admin_hand_check_draw($1, null, 100)`, [db.world.users.founder])).rejects.toThrow(/permission denied/);
  });
});

describe("the source breaker is not moved by the hand check", () => {
  it("drawing and recording failures leaves spot checks and source stats as they were", async () => {
    const tc = await testCity();
    const stats = () => db.asUser(`ops`, `select * from public.admin_source_stats order by source_id`);
    const spot = async () => (await db.one<{ n: string }>(`select count(*) as n from public.spot_checks`)).n;
    const humanOnly = async () => (await db.one<{ human_only: boolean }>(`select human_only from public.sources where id = $1`, [db.world.vendor])).human_only;
    const [s0, c0, h0] = [await stats(), await spot(), await humanOnly()];
    const r = expectOk(await db.act("curator", "handCheck.draw", { cityId: tc.city, size: 100 }));
    for (const it of await db.q<{ id: string }>(`select id from public.hand_check_items where run_id = $1`, [r.runId])) {
      expectOk(await db.act("curator", "handCheck.record", { itemId: it.id, isOpen: false, rightSpot: false, rightCategory: false, hoursRight: false }));
    }
    expect(await stats()).toEqual(s0);
    expect(await spot()).toBe(c0);
    expect(await humanOnly()).toBe(h0);
  });
});

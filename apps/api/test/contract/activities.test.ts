/**
 * Things to do: the list and the page. Only listed ones come back; hidden, removed, unsourced and
 * hidden-venue rows answer as if they did not exist. Needs the test database. All data is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Over = { status?: string; sourced?: boolean; sourceType?: string; placeId?: string; dayParts?: string[]; free?: boolean };

/** A made-up thing to do, checked just now so it is first in the list. */
async function seedActivity(over: Over = {}) {
  const tag = randomUUID().slice(0, 8);
  const title = `Test Walk ${tag}`;
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.activities (city_id, area_id, title, kind, place_id, point, day_parts, price_min_minor, price_max_minor, currency, last_checked, listing_status)
    select c.id, (select id from public.areas where city_id = c.id order by slug limit 1), ${title}, 'outdoors', ${over.placeId ?? null},
           extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography,
           ${over.dayParts ?? ["morning"]}, ${over.free ? 0 : null}, ${over.free ? 0 : null}, ${over.free ? "KES" : null}, now(), 'live'
      from public.cities c where c.slug = 'nairobi'
    returning id`;
  if (over.sourced !== false) {
    const [source] = await env.admin.sql<{ id: string }[]>`
      insert into public.sources (key, type, name, url_or_handle, licence_class, reliability)
      values (${`test_${tag}`}, ${over.sourceType ?? "site"}, ${`Made-up source ${tag}`}, ${`https://${tag}.example`}, 'open', 0.7) returning id`;
    await env.admin.sql`insert into public.activity_sources (activity_id, source_id, url) values (${a!.id}, ${source!.id}, ${`https://${tag}.example/walk`})`;
  }
  // Set after the source link: a removed thing to do takes no new one.
  if (over.status) await env.admin.sql`update public.activities set listing_status = ${over.status} where id = ${a!.id}`;
  return { id: a!.id, title, tag };
}

const listedIds = async () => (await caller(env).client.call("listActivities", { query: { limit: 48 } })).activities.map((a) => a.id);
const page = (activityId: string) => caller(env).client.call("getActivity", { params: { activityId } });

describe("things to do: list and page", () => {
  it("returns a listed one, signed out, with its sources; price not stated is not free", async () => {
    const walk = await seedActivity();
    expect(await listedIds()).toContain(walk.id);
    const { activity } = await page(walk.id);
    expect(activity).toMatchObject({ title: walk.title, kind: "outdoors", priceMinMinor: null, priceMaxMinor: null, dayParts: ["morning"], placeId: null });
    expect(activity.location?.lat).toBeCloseTo(-1.28, 4);
    expect(activity.sources).toEqual([expect.objectContaining({ name: `Made-up source ${walk.tag}`, url: `https://${walk.tag}.example/walk` })]);
  });

  it("says free only as stored, and never names a person's own source", async () => {
    const walk = await seedActivity({ free: true, sourceType: "user" });
    const { activity } = await page(walk.id);
    expect(activity).toMatchObject({ priceMinMinor: 0, priceMaxMinor: 0, currency: "KES" });
    expect(activity.sources).toEqual([expect.objectContaining({ name: "Plansy", url: null })]);
  });

  it("keeps one with no day parts or opening rule off the list, but its page answers", async () => {
    const bare = await seedActivity({ dayParts: [] });
    expect(await listedIds()).not.toContain(bare.id);
    expect((await page(bare.id)).activity.id).toBe(bare.id);
  });

  it("gives nothing for hidden, removed, unsourced, opted-out, hidden-venue or unknown ones", async () => {
    const [venue] = await seedPlaces(env, 1);
    const atHiddenVenue = await seedActivity({ placeId: venue! });
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${venue!}`;
    const optedOut = await seedActivity();
    await env.admin.sql`update public.sources set opted_out = true where key = ${`test_${optedOut.tag}`}`;
    const gone = [
      (await seedActivity({ status: "hidden" })).id,
      (await seedActivity({ status: "removed" })).id,
      (await seedActivity({ sourced: false })).id,
      optedOut.id,
      atHiddenVenue.id,
      randomUUID(),
    ];
    const listed = await listedIds();
    for (const id of gone) {
      expect(listed).not.toContain(id);
      expect((await expectApiError(page(id), 404, "not_found")).message).toBe("That thing to do isn't listed.");
    }
  });
});

describe("things to do: search and filters", () => {
  type Facts = { title?: string; kind?: string; priceMin?: number; priceMax?: number; setting?: string; kids?: boolean; groupMin?: number; groupMax?: number; ageLimit?: number; booking?: string; lat?: number; lng?: number };

  /** One word no other made-up row has, so a search sees only this test's things. */
  const word = () => `zq${randomUUID().replace(/[^a-z0-9]/g, "").slice(0, 10)}`;

  async function thing(mark: string, f: Facts = {}, over: Over = {}) {
    const a = await seedActivity(over);
    await env.admin.sql`
      update public.activities set
        title = ${`${f.title ?? "Test thing"} ${mark} ${a.tag}`}, kind = ${f.kind ?? "outdoors"},
        price_min_minor = ${f.priceMin ?? null}, price_max_minor = ${f.priceMax ?? null}, currency = ${f.priceMin === undefined && f.priceMax === undefined ? null : "KES"},
        setting = ${f.setting ?? null}, good_with_kids = ${f.kids ?? null}, group_min = ${f.groupMin ?? null}, group_max = ${f.groupMax ?? null},
        age_limit = ${f.ageLimit ?? null}, booking_method = ${f.booking ?? null},
        point = extensions.st_setsrid(extensions.st_makepoint(${f.lng ?? 36.8}, ${f.lat ?? -1.28}), 4326)::extensions.geography
      where id = ${a.id}`;
    return a.id;
  }

  type Query = Record<string, string | number>;
  const found = async (query: Query) => (await caller(env).client.call("listActivities", { query: { limit: 48, ...query } })).activities.map((a) => a.id).sort();
  const these = (...ids: string[]) => [...ids].sort();

  it("matches words in the title, the kind's name and the venue's name", async () => {
    const mark = word();
    const walk = await thing(mark, { title: "Forest walk" });
    const pots = await thing(mark, { title: "Pottery morning", kind: "classes_and_making" });
    expect(await found({ q: mark })).toEqual(these(walk, pots));
    expect(await found({ q: `forest walks ${mark}` })).toEqual([walk]);
    expect(await found({ q: `classes ${mark}` })).toEqual([pots]);
    const [venue] = await seedPlaces(env, 1);
    const name = word();
    await env.admin.sql`update public.places set name = ${`Made-up ${name} House`} where id = ${venue!}`;
    const atVenue = await thing(word(), {}, { placeId: venue! });
    expect(await found({ q: name })).toEqual([atVenue]);
    expect(await found({ q: word() })).toEqual([]);
  });

  it("leaves out a thing to do at a bar, until its words or its kind are asked for", async () => {
    const [cafe, bar] = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set category = 'drinks' where id = ${bar!}`;
    const [mark, at] = [word(), { lat: -3.21, lng: 38.77 }];
    const atCafe = await thing(mark, at, { placeId: cafe! });
    const atBar = await thing(mark, at, { placeId: bar! });
    const alone = await thing(mark, at);
    const near = { lat: at.lat, lng: at.lng, radiusKm: 1 };
    expect(await found(near)).toEqual(these(atCafe, alone));
    expect(await found({ ...near, categories: "outdoors" })).toEqual(these(atCafe, atBar, alone));
    expect(await found({ q: mark })).toEqual(these(atCafe, atBar, alone));
  });

  it("never finds a hidden, removed, unsourced, hidden-venue or not-yet-timed one", async () => {
    const mark = word();
    const [venue] = await seedPlaces(env, 1);
    const shown = await thing(mark);
    await thing(mark, {}, { status: "hidden" });
    await thing(mark, {}, { status: "removed" });
    await thing(mark, {}, { sourced: false });
    await thing(mark, {}, { dayParts: [] });
    await thing(mark, {}, { placeId: venue! });
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${venue!}`;
    expect(await found({ q: mark })).toEqual([shown]);
  });

  it("narrows by kind, price, and free only as stated", async () => {
    const mark = word();
    const free = await thing(mark, { priceMin: 0, priceMax: 0 });
    const cheap = await thing(mark, { priceMin: 50_000, priceMax: 300_000, kind: "wildlife" });
    const dear = await thing(mark, { priceMin: 400_000, priceMax: 400_000, kind: "games_and_fun" });
    const unstated = await thing(mark);
    expect(await found({ q: mark })).toEqual(these(free, cheap, dear, unstated));
    expect(await found({ q: mark, categories: "wildlife,games_and_fun" })).toEqual(these(cheap, dear));
    expect(await found({ q: mark, free: "true" })).toEqual([free]);
    expect(await found({ q: mark, maxPriceMinor: 150_000 })).toEqual(these(free, cheap));
  });

  it("narrows by setting, kids, group size, age and booking", async () => {
    const mark = word();
    const out = await thing(mark, { setting: "outdoor", kids: true, groupMin: 2, groupMax: 6, booking: "link" });
    const inside = await thing(mark, { setting: "indoor", kids: false, groupMin: 8, ageLimit: 12, booking: "walk_in" });
    const both = await thing(mark, { setting: "both", booking: "call" });
    const unknown = await thing(mark);
    expect(await found({ q: mark, setting: "outdoor" })).toEqual(these(out, both));
    expect(await found({ q: mark, setting: "indoor" })).toEqual(these(inside, both));
    expect(await found({ q: mark, kids: "true" })).toEqual([out]);
    expect(await found({ q: mark, groupSize: 4 })).toEqual(these(out, both, unknown));
    expect(await found({ q: mark, groupSize: 10 })).toEqual(these(inside, both, unknown));
    expect(await found({ q: mark, minAge: 6 })).toEqual(these(out, both, unknown));
    expect(await found({ q: mark, bookable: "true" })).toEqual(these(out, both));
  });

  it("keeps to a radius around a point", async () => {
    const mark = word();
    const near = await thing(mark, { lat: -1.265, lng: 36.805 });
    await thing(mark, { lat: -1.4, lng: 36.95 });
    expect(await found({ q: mark, lat: -1.265, lng: 36.805, radiusKm: 3 })).toEqual([near]);
    await expectApiError(found({ q: mark, lat: -1.265 }), 400, "bad_request");
  });

  it("leaves out a hidden area and notes a warned one", async () => {
    const mark = word();
    const a = await thing(mark);
    const [at] = await env.admin.sql<{ areaId: string }[]>`select area_id as "areaId" from public.activities where id = ${a}`;
    const areaId = at!.areaId;
    const [advisory] = await env.admin.sql<{ id: string }[]>`
      insert into public.area_advisories (area_id, first_day, last_day, level, message)
      values (${areaId}, current_date - 1, current_date + 1, 'warn', 'Made-up roadworks.') returning id`;
    try {
      const { activities } = await caller(env).client.call("listActivities", { query: { q: mark } });
      expect(activities).toEqual([expect.objectContaining({ id: a, advisory: expect.objectContaining({ message: "Made-up roadworks." }) })]);
      await env.admin.sql`update public.area_advisories set level = 'hide' where id = ${advisory!.id}`;
      expect(await found({ q: mark })).toEqual([]);
    } finally {
      await env.admin.sql`update public.area_advisories set lifted_at = now() where id = ${advisory!.id}`;
    }
  });
});

describe("things to do: whether the limit left something out", () => {
  it("is said by the server, also when a row in a hidden area goes after the cut", async () => {
    const walks = [];
    for (let i = 0; i < 4; i++) walks.push(await seedActivity());
    const word = `cutword${randomUUID().slice(0, 8)}`;
    const ids = walks.map((w) => w.id);
    await env.admin.sql`update public.activities set title = title || ' ' || ${word} where id = any(${ids}::uuid[])`;
    const ask = async (limit: number) => {
      const r = await caller(env).client.call("listActivities", { query: { q: word, limit } });
      return [r.activities.length, r.hasMore];
    };
    expect(await ask(5)).toEqual([4, false]);
    expect(await ask(4)).toEqual([4, false]);
    expect(await ask(3)).toEqual([3, true]);

    // The one checked last is first in the list, and its area (made up, for this test) is hidden.
    const [area] = await env.admin.sql<{ id: string }[]>`
      insert into public.areas (city_id, slug, name) select id, ${`test-${word}`}, 'Test Hidden' from public.cities where slug = 'nairobi' returning id`;
    await env.admin.sql`update public.activities set area_id = ${area!.id}, last_checked = now() + interval '1 second' where id = ${ids[0]!}`;
    await env.admin.sql`
      insert into public.area_advisories (area_id, first_day, last_day, level, message)
      values (${area!.id}, (now() at time zone 'Africa/Nairobi')::date, (now() at time zone 'Africa/Nairobi')::date + 1, 'hide', 'Made-up roads closed.')`;
    expect(await ask(3)).toEqual([2, true]);
    expect(await ask(4)).toEqual([3, false]);
  });
});

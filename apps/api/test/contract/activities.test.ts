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

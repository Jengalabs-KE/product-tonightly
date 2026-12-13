/**
 * pt26 (plan/17 T26): vibe tags on Takes, shown on the place page and used as an Explore filter.
 * Needs the database, so the server's batched gate runs it:
 *   cd apps/api && npx vitest run --config src/modules/takes/vitest.config.ts src/modules/takes/test/vibes.test.ts
 * Everything here is made up: invented places and accounts, with no real person or contact.
 */
import { PlaceResponse, SearchResponse, VIBE_TAGS } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp } from "../../../../test/helpers";
import { quick, takesEnv, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

async function get(path: string): Promise<{ status: number; json: unknown }> {
  const res = await env.app.request(`http://api.test${path}`, { headers: { "x-forwarded-for": fakeIp() } });
  return { status: res.status, json: await res.json() };
}
async function placeVibes(placeId: string): Promise<string[] | undefined> {
  const r = await get(`/places/${placeId}`);
  expect(r.status).toBe(200);
  return PlaceResponse.parse(r.json).place.vibes;
}

describe("vibe tags on Takes", () => {
  it("the four vibe tags are shared tags a Take can carry", async () => {
    const rows = await env.admin.sql<{ slug: string; status: string }[]>`
      select slug, status from public.tags where slug = any (${VIBE_TAGS.map((v) => v.slug)}::text[]) order by slug`;
    expect(rows.map((r) => [r.slug, r.status])).toEqual(
      [...VIBE_TAGS].map((v) => v.slug).sort().map((s) => [s, "shared"]),
    );
  });

  it("shows on the place page, and goes when the last live Take with it goes", async () => {
    const place = await env.place({ category: "drinks" });
    expect(await placeVibes(place)).toEqual([]);

    const a = await env.person();
    const b = await env.person();
    const t1 = (await a.api.call("createTake", { body: { ...quick(place, 4).body, tags: ["chill", "tasty"] } })).take;
    expect(await placeVibes(place)).toEqual(["chill"]); // a tag that is not a vibe is not listed
    const t2 = (await b.api.call("createTake", { body: { ...quick(place, 5).body, tags: ["chill", "good-for-dates"] } })).take;
    // Most used first.
    expect(await placeVibes(place)).toEqual(["chill", "good-for-dates"]);

    await b.api.call("deleteTake", { params: { takeId: t2.id } });
    expect(await placeVibes(place)).toEqual(["chill"]);
    await a.api.call("deleteTake", { params: { takeId: t1.id } });
    expect(await placeVibes(place)).toEqual([]);
  });

  it("a Take that is removed by moderation takes its vibe with it", async () => {
    const place = await env.place({ category: "food" });
    const a = await env.person();
    const t = (await a.api.call("createTake", { body: { ...quick(place, 4).body, tags: ["quick-bite"] } })).take;
    expect(await placeVibes(place)).toEqual(["quick-bite"]);
    await env.admin.sql`update public.takes set status = 'removed' where id = ${t.id}`;
    expect(await placeVibes(place)).toEqual([]);
  });

  it("a vibe the venue added (not a Take) is not shown as a vibe", async () => {
    const place = await env.place({ category: "food" });
    await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin, count)
                        select ${place}, id, 'venue', 1 from public.tags where slug = 'with-friends'`;
    expect(await placeVibes(place)).toEqual([]);
  });
});

describe("GET /search with vibes", () => {
  it("returns only places whose live Takes carry every vibe asked for", async () => {
    const both = await env.place({ category: "food", lat: -1.2921, lng: 36.8219 });
    const one = await env.place({ category: "food", lat: -1.2922, lng: 36.822 });
    const venueOnly = await env.place({ category: "food", lat: -1.2923, lng: 36.8221 });
    const a = await env.person();
    await a.api.call("createTake", { body: { ...quick(both, 4).body, tags: ["chill", "with-friends"] } });
    await a.api.call("createTake", { body: { ...quick(one, 4).body, tags: ["chill"] } });
    await env.admin.sql`insert into public.place_tags (place_id, tag_id, origin, count)
                        select ${venueOnly}, id, 'venue', 1 from public.tags where slug in ('chill', 'with-friends')`;
    await env.admin.sql`select ranking.refresh_places(${[both, one, venueOnly]}::uuid[])`;

    const ask = async (vibes: string) => {
      const r = await get(`/search?city=nairobi&lat=-1.2921&lng=36.8219&pointFrom=map_pick&radiusKm=1&limit=49&vibes=${vibes}`);
      expect(r.status).toBe(200);
      return SearchResponse.parse(r.json).results;
    };
    const chill = (await ask("chill")).map((x) => x.id);
    expect(chill).toEqual(expect.arrayContaining([both, one]));
    expect(chill).not.toContain(venueOnly);
    const two = (await ask("chill,with-friends")).map((x) => x.id);
    expect(two).toContain(both);
    expect(two).not.toContain(one);
    expect(two).not.toContain(venueOnly);
    // Vibes are for places: no events come back.
    expect((await ask("chill")).every((x) => x.kind === "place")).toBe(true);
  });

  it("refuses a vibe that is not on the list", async () => {
    expect((await get("/search?city=nairobi&vibes=romantic")).status).toBe(400);
  });
});

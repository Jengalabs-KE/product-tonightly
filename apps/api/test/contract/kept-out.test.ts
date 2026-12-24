/**
 * Casinos, betting shops and strip clubs are not in the app (docs/product/27-store-age-rating.md):
 * whatever writes one, it is not listed, and no read gives it. Made-up places only.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isGoingOut, isKeptOut, KEPT_OUT_SUBCATEGORIES } from "../../../../packages/core/src/categories";
import { caller, signIn, testEnv, type TestEnv } from "../helpers";

const WORD = `zq${randomUUID().replace(/[^a-f]/g, "").slice(0, 8)}k`;
let env: TestEnv;
let cityId: string;
let hotel: string;

async function place(name: string, category: string, subcategory: string | null, status = "live"): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.places (name, category, subcategory, location, city_id, listing_status)
    values (${`${WORD} ${name}`}, ${category}, ${subcategory},
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.27), 4326)::extensions.geography, ${cityId}, ${status}) returning id`;
  return p!.id;
}
async function event(placeId: string | null, subcategories: string[] = []): Promise<string> {
  const [e] = await env.admin.sql<{ id: string }[]>`
    insert into public.events (title, category, subcategories, starts_at, ends_at, city_id, listing_status, label, place_id, venue_text)
    values (${`${WORD} Night`}, 'events', ${subcategories}, now() + interval '1 day', now() + interval '1 day 3 hours', ${cityId}, 'live', 'verified', ${placeId}, ${placeId ? null : 'Made-up Hall'}) returning id`;
  return e!.id;
}
const status = async (table: "places" | "events", id: string) =>
  (await env.admin.sql<{ s: string }[]>`select listing_status as s from ${env.admin.sql(`public.${table}`)} where id = ${id}`)[0]!.s;

beforeAll(async () => {
  env = await testEnv();
  const [c] = await env.admin.sql<{ id: string }[]>`
    insert into public.cities (slug, name, country, time_zone, currency)
    values (${`test-kept-${WORD}`}, 'Test Kept Out City', 'KE', 'Africa/Nairobi', 'KES') returning id`;
  cityId = c!.id;
  hotel = await place("Hotel", "hospitality", "hotel");
});
afterAll(async () => env.close());

describe("casinos, betting shops and strip clubs", () => {
  it.each([["casino", "nightlife"], ["Strip Club", "nightlife"], ["adult_entertainment_venue", "nightlife"], ["betting_center", "other"], ["casino", "events"]])(
    "a new %s filed under %s is not listed, and no search or page gives it", async (sub, category) => {
      const id = await place(`House ${sub}`, category, sub);
      expect(await status("places", id)).toBe("hidden");
      const me = await signIn(env);
      for (const client of [caller(env).client, me.client]) {
        await expect(client.call("getPlace", { params: { placeId: id } })).rejects.toThrow();
        for (const q of [{ q: `${WORD} House` }, { category: "nightlife" as const }, { category: "other" as const }, { scope: "all" as const, q: WORD }]) {
          expect((await client.call("searchPlaces", { query: { cityId, limit: 50, ...q } })).places.map((p) => p.id)).not.toContain(id);
        }
      }
    });

  it("a listed place that turns out to be one goes off the list, and so do its events", async () => {
    const id = await place("Lounge", "nightlife", "lounge");
    const night = await event(id);
    expect([await status("places", id), await status("events", night)]).toEqual(["live", "live"]);
    await env.admin.sql`update public.places set subcategory = 'casino' where id = ${id}`;
    expect([await status("places", id), await status("events", night)]).toEqual(["hidden", "hidden"]);
  });

  it("nobody can list one again while it is filed as one; once the kind is put right they can", async () => {
    const id = await place("Misfiled", "nightlife", "casino");
    await env.admin.sql`update public.places set listing_status = 'live' where id = ${id}`;
    expect(await status("places", id)).toBe("hidden");
    await env.admin.sql`update public.places set subcategory = 'lounge' where id = ${id}`;
    await env.admin.sql`update public.places set listing_status = 'live' where id = ${id}`;
    expect(await status("places", id)).toBe("live");
  });

  it("an event at one, or called one, is not listed; an event at a hotel is", async () => {
    const casino = await place("Tables", "nightlife", "casino");
    expect(await status("events", await event(casino))).toBe("hidden");
    expect(await status("events", await event(null, ["casino"]))).toBe("hidden");
    expect(await status("events", await event(hotel, ["live-music"]))).toBe("live");
  });

  it("the read rule holds by itself: a row that is live all the same is given to nobody", async () => {
    const id = await place("Slipped", "nightlife", "casino");
    await env.admin.sql.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`update public.places set listing_status = 'live' where id = ${id}`;
    });
    expect(await status("places", id)).toBe("live");
    await expect(caller(env).client.call("getPlace", { params: { placeId: id } })).rejects.toThrow();
    const [r] = await env.admin.sql<{ live: boolean }[]>`select private.place_is_live(${id}) as live`;
    expect(r!.live).toBe(false);
  });

  it("a removed place stays removed", async () => {
    const id = await place("Gone", "nightlife", "casino", "removed");
    expect(await status("places", id)).toBe("removed");
  });

  it("packages/core and the database agree on the list, and neither calls one a going-out place", async () => {
    for (const sub of [...KEPT_OUT_SUBCATEGORIES, "Strip Club", "casino ", "lounge", "bar", "", null]) {
      const [row] = await env.admin.sql<{ out: boolean; going: boolean }[]>`
        select private.is_kept_out(${sub}) as out, private.is_going_out('nightlife', ${sub}) as going`;
      expect(row, String(sub)).toEqual({ out: isKeptOut(sub), going: isGoingOut("nightlife", sub) });
    }
    expect(isKeptOut("casino") && isKeptOut("strip_club") && !isKeptOut("lounge")).toBe(true);
  });
});

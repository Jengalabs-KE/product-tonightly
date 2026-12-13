/** ps202: a merged place credits every source it draws on; a split takes the added credit off. Needs the test database. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const OVERTURE = { source: "overture", licence: "CDLA-Permissive-2.0", attribution: "Overture Maps Foundation" };
const OSM = { source: "osm", licence: "ODbL-1.0", attribution: "© OpenStreetMap contributors (ODbL 1.0)" };

async function credit(placeId: string, c: typeof OVERTURE) {
  await env.admin.sql`insert into public.place_sources (place_id, source, source_id, licence, attribution)
                       values (${placeId}, ${c.source}, ${c.source + "-test-" + placeId}, ${c.licence}, ${c.attribution})`;
}

describe("credits across merged records", () => {
  it("a merged place credits both sources, and a split removes the added one", async () => {
    const [kept, merged] = await seedPlaces(env, 2);
    await credit(kept!, OVERTURE);
    await credit(merged!, OSM);
    const [row] = await env.admin.sql<{ id: string }[]>`
      select (private.auto_merge_places(${kept!}::uuid, ${merged!}::uuid, 0.97) ->> 'merge_id') as id`;
    const mergeId = row!.id;
    const visitor = caller(env);
    const after = await visitor.client.call("getPlace", { params: { placeId: kept! } });
    expect(after.place.credits).toEqual([OSM, OVERTURE]);

    // A staff split: the merged record comes back with its own credit, and the kept one loses it.
    const staff = await signIn(env);
    await env.admin.sql`insert into public.staff_roles (user_id, role) values (${staff.userId}, 'curator')`;
    await env.admin.sql`select private.admin_merge_undo(${staff.userId}::uuid, ${mergeId}::uuid, 'not the same venue')`;
    const split = await visitor.client.call("getPlace", { params: { placeId: kept! } });
    expect(split.place.credits).toEqual([OVERTURE]);
    const back = await visitor.client.call("getPlace", { params: { placeId: merged! } });
    expect(back.place.credits).toEqual([OSM]);
  });

  it("all levels, distinct, and never a removed record's or a paused source's credit", async () => {
    const [a, b, c] = await seedPlaces(env, 3);
    await credit(a!, OVERTURE);
    await credit(b!, OSM);
    await credit(c!, OVERTURE); // the same credit twice is shown once
    // c was merged into b by staff before, then b into a: a credits all three, once each.
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${c!}`;
    await env.admin.sql`insert into public.merges (kind, kept_id, merged_id) values ('place', ${b!}, ${c!})`;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${b!}`;
    await env.admin.sql`insert into public.merges (kind, kept_id, merged_id) values ('place', ${a!}, ${b!})`;
    const visitor = caller(env);
    expect((await visitor.client.call("getPlace", { params: { placeId: a! } })).place.credits).toEqual([OSM, OVERTURE]);

    // A paused source's credit from a merged record is not shown (purge pauses it, then deletes rows).
    await env.admin.sql`update public.sources set paused = true where key = 'osm'`;
    try {
      expect((await visitor.client.call("getPlace", { params: { placeId: a! } })).place.credits).toEqual([OVERTURE]);
    } finally {
      await env.admin.sql`update public.sources set paused = false where key = 'osm'`;
    }

    // A removed record merged in gives no credit.
    await env.admin.sql`update public.places set listing_status = 'removed' where id = ${b!}`;
    expect((await visitor.client.call("getPlace", { params: { placeId: a! } })).place.credits).toEqual([OVERTURE]);
  });
});

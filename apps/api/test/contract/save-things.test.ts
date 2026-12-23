// pf23: a thing to do can be saved. Only a listed one; it leaves the list when it is taken off; each
// person has only their own; it goes with the account. Needs the test database. All names are made up.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
let areaId: string;
let cityId: string;
beforeAll(async () => {
  env = await testEnv();
  const [area] = await env.admin.sql<{ id: string; cityId: string }[]>`
    select id, city_id as "cityId" from public.areas order by id limit 1`;
  areaId = area!.id;
  cityId = area!.cityId;
});
afterAll(async () => {
  await env.close();
});

/** The list as the contract read before pf23 (packages/contracts/src/people.ts at 74276bebf^). Frozen. */
const OlderSaveList = z.object({
  saves: z.array(z.object({
    id: z.uuid(),
    placeId: z.uuid().nullable(),
    eventId: z.uuid().nullable(),
    collectionId: z.uuid().nullable(),
    folder: z.string().nullable(),
    sourceLink: z.string().nullable().optional(),
    createdAt: z.string(),
  }).refine((s) => s.placeId !== null || s.eventId !== null, { message: "a row the older app cannot open" })),
});

/** How an app that can open things asks. */
const WITH_THINGS = { query: { things: "1" } } as const;

/** A listed thing to do: live, with one source that is on. */
async function thing(listing = "live"): Promise<string> {
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.activities (city_id, area_id, title, kind, point, listing_status)
    values (${cityId}, ${areaId}, 'Made-up pottery class', 'classes_and_making',
            extensions.st_setsrid(extensions.st_makepoint(36.8, -1.26), 4326)::extensions.geography, ${listing})
    returning id`;
  const tag = a!.id.slice(0, 8);
  const [s] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, licence_class, reliability)
    values (${`test_${tag}`}, 'site', ${`Made-up source ${tag}`}, ${`https://${tag}.example`}, 'open', 0.7) returning id`;
  await env.admin.sql`insert into public.activity_sources (activity_id, source_id) values (${a!.id}, ${s!.id})`;
  return a!.id;
}

describe("saving a thing to do", () => {
  it("saves once, lists it beside places, and unsaves", async () => {
    const me = await signIn(env);
    const id = await thing();
    const [place] = (await seedPlaces(env, 1)) as [string];
    await me.client.call("createSave", { body: { placeId: place } });
    const first = await me.client.call("createSave", { body: { activityId: id } });
    expect(first.save).toMatchObject({ activityId: id, placeId: null, eventId: null });
    const again = await me.client.call("createSave", { body: { activityId: id, folder: "Weekend" } });
    expect(again.save.id).toBe(first.save.id);
    const { saves } = await me.client.call("listSaves", WITH_THINGS);
    expect(saves).toHaveLength(2);
    expect(saves.find((s) => s.activityId === id)).toMatchObject({ folder: "Weekend" });
    await me.client.call("deleteSave", { params: { saveId: first.save.id } });
    expect((await me.client.call("listSaves", WITH_THINGS)).saves.map((s) => s.placeId)).toEqual([place]);
  });

  it("refuses one that is not listed, two targets at once, and a link on a thing", async () => {
    const me = await signIn(env);
    const hidden = await thing("hidden");
    await expect(me.client.call("createSave", { body: { activityId: hidden } })).rejects.toMatchObject({ status: 404 });
    await expect(me.client.call("createSave", { body: { activityId: "00000000-0000-4000-8000-00000000f23f" } })).rejects.toMatchObject({ status: 404 });
    const live = await thing();
    const [place] = (await seedPlaces(env, 1)) as [string];
    await expect(me.client.call("createSave", { body: { activityId: live, placeId: place } })).rejects.toThrow();
    await expect(me.client.call("createSave", { body: { activityId: live, sourceLink: "https://tiktok.com/a" } })).rejects.toThrow();
  });

  it("leaves the list when it is hidden, keeps the row, and comes back", async () => {
    const me = await signIn(env);
    const id = await thing();
    await me.client.call("createSave", { body: { activityId: id } });
    await env.admin.sql`update public.activities set listing_status = 'hidden' where id = ${id}`;
    expect((await me.client.call("listSaves", WITH_THINGS)).saves).toEqual([]);
    const [row] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.saves where user_id = ${me.userId}`;
    expect(row!.n).toBe(1);
    await env.admin.sql`update public.activities set listing_status = 'live' where id = ${id}`;
    expect((await me.client.call("listSaves", WITH_THINGS)).saves.map((s) => s.activityId)).toEqual([id]);
  });

  it("sends an app from before things to do only what it can open", async () => {
    const me = await signIn(env);
    const id = await thing();
    const [place] = (await seedPlaces(env, 1)) as [string];
    await me.client.call("createSave", { body: { activityId: id } });
    await me.client.call("createSave", { body: { placeId: place } });
    // The older app asks with no query, and opens each row as its place or, failing that, its event.
    const old = OlderSaveList.parse(await me.client.call("listSaves"));
    expect(old.saves.map((s) => [s.placeId, s.eventId])).toEqual([[place, null]]);
    // An app that knows things asks for them.
    const { saves } = await me.client.call("listSaves", WITH_THINGS);
    expect(saves.map((s) => s.activityId ?? s.placeId).sort()).toEqual([id, place].sort());
  });

  it("keeps two people apart, and deleting an account deletes its saves", async () => {
    const [amina, brian] = [await signIn(env), await signIn(env)];
    const id = await thing();
    const mine = await amina.client.call("createSave", { body: { activityId: id } });
    expect((await brian.client.call("listSaves", WITH_THINGS)).saves).toEqual([]);
    await expect(brian.client.call("deleteSave", { params: { saveId: mine.save.id } })).rejects.toMatchObject({ status: 404 });
    await brian.client.call("createSave", { body: { activityId: id } });
    await env.admin.sql`select private.delete_account(${amina.userId}, false)`;
    const rows = await env.admin.sql<{ userId: string }[]>`select user_id as "userId" from public.saves where activity_id = ${id}`;
    expect(rows.map((r) => r.userId)).toEqual([brian.userId]);
  });
});

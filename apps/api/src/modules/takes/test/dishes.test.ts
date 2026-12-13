/**
 * pt31 (plan/17 T31): a Take can tag a dish; the place page's "Popular here" strip ranks dishes by
 * how many Takes name them. Needs the database:
 *   cd apps/api && npx vitest run --config src/modules/takes/vitest.config.ts src/modules/takes/test/dishes.test.ts
 * Everything here is made up: invented places, dishes and accounts, with no real person or contact.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanDishes } from "../takes";
import { expectError, quick, takesEnv, type Person, type TakesEnv } from "./helpers";

let env: TakesEnv;
beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env.close();
});

const popular = async (placeId: string) => (await env.anon.call("getPopularDishes", { params: { placeId } })).dishes;

async function takeWith(place: string, dishes: string[], who?: Person, more: Record<string, unknown> = {}) {
  const p = who ?? (await env.person());
  const take = (await p.api.call("createTake", { body: { ...quick(place, 4).body, dishes, ...more } })).take;
  return { p, take };
}

describe("a Take tags a dish", () => {
  it("keeps up to 3, tidied, each once; the Take shows them; an edit changes them and is dated", async () => {
    const place = await env.place({ category: "food" });
    const { p, take } = await takeWith(place, ["  Mbuzi   choma ", "mbuzi choma", "Kachumbari"]);
    expect(take.dishes).toEqual(["Mbuzi choma", "Kachumbari"]);
    expect(take.editedAt).toBeNull();
    const edited = (await p.api.call("updateTake", { params: { takeId: take.id }, body: { dishes: ["Ugali and sukuma"] } })).take;
    expect(edited.dishes).toEqual(["Ugali and sukuma"]);
    expect(edited.editedAt).not.toBeNull();
    // Others read the dishes on the Take too.
    expect((await env.anon.call("getTake", { params: { takeId: take.id } })).take.dishes).toEqual(["Ugali and sukuma"]);
  });

  it("refuses more than 3, a phone number, an email or listed words, without repeating them", async () => {
    const place = await env.place({ category: "food" });
    const p = await env.person();
    await expectError(p.api.call("createTake", { body: { ...quick(place).body, dishes: ["a", "b", "c", "d"] } }), 400);
    const phone = await expectError(p.api.call("createTake", { body: { ...quick(place).body, dishes: ["Call 0712 345 678"] } }), 400);
    expect(JSON.stringify(phone)).not.toContain("0712");
    await expectError(p.api.call("createTake", { body: { ...quick(place).body, dishes: ["chef@example.com"] } }), 400);
    const words = await expectError(p.api.call("createTake", { body: { ...quick(place).body, dishes: ["@$$hole wings"] } }), 400);
    expect(JSON.stringify(words)).not.toContain("wings");
    expect(cleanDishes(["Pilau", " pilau ", "", "Chapati"])).toEqual(["Pilau", "Chapati"]);
  });
});

describe("Popular here", () => {
  it("ranks by Takes, needs two different people, matches case, counts a photo tag on the same Take once", async () => {
    const place = await env.place({ category: "food" });
    const a = await env.person();
    const b = await env.person();
    const c = await env.person();
    await takeWith(place, ["Mbuzi choma", "Kachumbari"], a);
    await takeWith(place, ["mbuzi choma"], b);
    await takeWith(place, ["Mbuzi Choma", "Kachumbari"], c);
    // Only one person named this: never shown.
    const solo = await takeWith(place, ["Secret off-menu thing"]);
    expect(await popular(place)).toEqual([
      { name: "Mbuzi choma", takes: 3 },
      { name: "Kachumbari", takes: 2 },
    ]);
    // A photo tagged with the same dish on the same Take does not count twice.
    await env.admin.sql`insert into public.take_media (take_id, storage_path, dish_tag) values (${solo.take.id}, ${`${solo.p.userId}/x.jpg`}, 'Mbuzi choma')`;
    expect((await popular(place))[0]).toEqual({ name: "Mbuzi choma", takes: 4 });
    await env.admin.sql`insert into public.take_media (take_id, storage_path, dish_tag) values (${solo.take.id}, ${`${solo.p.userId}/y.jpg`}, 'mbuzi choma')`;
    expect((await popular(place))[0]).toEqual({ name: "Mbuzi choma", takes: 4 });
    // Names and counts only.
    const raw = await env.app.request(`http://api.test/places/${place}/dishes`);
    const body = JSON.stringify(await raw.json());
    for (const who of [a, b, c]) expect(body).not.toContain(who.userId);
  });

  it("leaves out removed, hidden, deleted and friends-only Takes, and suspended authors", async () => {
    const place = await env.place({ category: "food" });
    const t = [] as Awaited<ReturnType<typeof takeWith>>[];
    for (let i = 0; i < 6; i++) t.push(await takeWith(place, ["Pilau"]));
    expect(await popular(place)).toEqual([{ name: "Pilau", takes: 6 }]);
    await env.admin.sql`update public.takes set status = 'removed' where id = ${t[0]!.take.id}`;
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${t[1]!.take.id}`;
    await t[2]!.p.api.call("deleteTake", { params: { takeId: t[2]!.take.id } });
    await env.admin.sql`insert into public.user_profiles (user_id, privacy) values (${t[3]!.p.userId}, '{"takes": "friends"}'::jsonb)
                        on conflict (user_id) do update set privacy = public.user_profiles.privacy || '{"takes": "friends"}'::jsonb`;
    expect(await popular(place)).toEqual([{ name: "Pilau", takes: 2 }]);
    await env.admin.sql`update public.users set status = 'suspended' where id = ${t[4]!.p.userId}`;
    // One person left: under the two-people line.
    expect(await popular(place)).toEqual([]);
  });

  it("a hidden place or one under a takedown shows nothing; a Take under a takedown does not count", async () => {
    const place = await env.place({ category: "food" });
    const t = [] as Awaited<ReturnType<typeof takeWith>>[];
    for (let i = 0; i < 3; i++) t.push(await takeWith(place, ["Samaki wa kupaka"]));
    expect(await popular(place)).toEqual([{ name: "Samaki wa kupaka", takes: 3 }]);

    const takeTarget = env.admin.sql.json([{ table: "takes", id: t[0]!.take.id }] as never);
    await env.admin.sql`insert into public.takedown_requests (channel, scope, targets, details) values ('listing_button', 'item', ${takeTarget}, 'Made-up request.')`;
    expect(await popular(place)).toEqual([{ name: "Samaki wa kupaka", takes: 2 }]);
    // The console names one Take as a text target "item:take:<id>": that holds it out too.
    const itemTarget = env.admin.sql.json([`item:take:${t[1]!.take.id}`] as never);
    const [item] = await env.admin.sql<{ id: string }[]>`
      insert into public.takedown_requests (channel, scope, targets, details) values ('listing_button', 'item', ${itemTarget}, 'Made-up request.') returning id`;
    // One Take left, one person: under the two-people line.
    expect(await popular(place)).toEqual([]);
    await env.admin.sql`delete from public.takedown_requests where id = ${item!.id}`;
    // A takedown of the Take empties its dishes.
    await env.admin.sql`select private.take_takedown(${t[1]!.take.id}::uuid)`;
    const [gone] = await env.admin.sql<{ dishes: string[] }[]>`select dishes from public.takes where id = ${t[1]!.take.id}`;
    expect(gone!.dishes).toEqual([]);
    await takeWith(place, ["Samaki wa kupaka"]);
    expect(await popular(place)).toEqual([{ name: "Samaki wa kupaka", takes: 2 }]);

    const placeTarget = env.admin.sql.json([{ table: "places", id: place }] as never);
    const [req] = await env.admin.sql<{ id: string }[]>`
      insert into public.takedown_requests (channel, scope, targets, details) values ('listing_button', 'item', ${placeTarget}, 'Made-up request.') returning id`;
    expect(await popular(place)).toEqual([]);
    await env.admin.sql`delete from public.takedown_requests where id = ${req!.id}`;
    expect(await popular(place)).toHaveLength(1);

    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${place}`;
    expect(await popular(place)).toEqual([]);
  });

  it("an unknown place has an empty strip; the limit is kept", async () => {
    expect(await popular("00000000-0000-4000-8000-00000000ab31")).toEqual([]);
    const place = await env.place({ category: "drinks" });
    const people = [await env.person(), await env.person()];
    const names = ["Dawa", "Mango mojito", "Tusker", "Passion juice"];
    for (const p of people) await takeWith(place, names.slice(0, 3), p);
    const two = (await env.anon.call("getPopularDishes", { params: { placeId: place }, query: { limit: 2 } })).dishes;
    expect(two).toHaveLength(2);
  });
});

/** Pitch a spot's ideas (`GET /plans/:planId/pitch-ideas`, plan/19 3b.2). Every place here is made up. */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("pitch ideas", () => {
  it("offers a member the Plan area's places, drops what is already pitched, and refuses a stranger", async () => {
    const slug = `madeup${randomUUID().slice(0, 8)}`;
    const [area] = await env.admin.sql<{ id: string }[]>`
      insert into public.areas (city_id, slug, name)
      select id, ${slug}, ${slug} from public.cities where slug = 'nairobi' returning id`;
    const places = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set area_id = ${area!.id} where id = any(${places}::uuid[])`;
    await env.admin.sql`select ranking.refresh_places(${places}::uuid[])`;
    const a = await signIn(env);
    const { plan } = await a.client.call("createPlan", { body: { occasion: "dinner", areaId: area!.id, ...tomorrowEvening() } });
    const ideas = async () => (await a.client.call("pitchIdeas", { params: { planId: plan.id } })).ideas.map((i) => i.id);

    expect(await ideas()).toEqual(expect.arrayContaining(places));
    await a.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[0]! } });
    const after = await ideas();
    expect(after).not.toContain(places[0]);
    expect(after).toContain(places[1]);

    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("pitchIdeas", { params: { planId: plan.id } }), 404);
  });

  it("offers a bar only when the plan is for drinks or a night out; so does search with nothing asked", async () => {
    const slug = `madeup${randomUUID().slice(0, 8)}`;
    const [area] = await env.admin.sql<{ id: string }[]>`
      insert into public.areas (city_id, slug, name)
      select id, ${slug}, ${slug} from public.cities where slug = 'nairobi' returning id`;
    const [grill, bar] = await seedPlaces(env, 2);
    await env.admin.sql`update public.places set area_id = ${area!.id} where id = any(${[grill!, bar!]}::uuid[])`;
    await env.admin.sql`update public.places set category = 'drinks' where id = ${bar!}`;
    await env.admin.sql`select ranking.refresh_places(${[grill!, bar!]}::uuid[])`;
    const a = await signIn(env);
    const ideas = async (occasion: "dinner" | "night_out") => {
      const { plan } = await a.client.call("createPlan", { body: { occasion, areaId: area!.id, ...tomorrowEvening() } });
      return (await a.client.call("pitchIdeas", { params: { planId: plan.id } })).ideas.map((i) => i.id);
    };
    const dinner = await ideas("dinner");
    expect(dinner).toContain(grill);
    expect(dinner).not.toContain(bar);
    expect(await ideas("night_out")).toContain(bar);

    const found = async (query: Record<string, unknown>) =>
      (await a.client.call("search", { query: { areaIds: area!.id, limit: 30, ...query } as never })).results.map((r) => r.id);
    expect(await found({})).toEqual([grill]);
    expect(await found({ kinds: "place" })).toEqual([grill]);
    expect(await found({ categories: "drinks" })).toEqual([bar]);
  });
});

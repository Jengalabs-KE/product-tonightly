/**
 * A place the source switch hid is never in search or nearby, even for a member of a running plan that keeps
 * it. That member can still open the place page (the plan links to it). pu2 fix2, review finding 2.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

describe("a switched-off place and search", () => {
  it("is not found by name or nearby, even by a member of a plan that keeps it; the member can still open it", async () => {
    const [p1] = await seedPlaces(env, 1);
    // A spot no other seeded place uses.
    await env.admin.sql`update public.places set location = extensions.st_setsrid(extensions.st_makepoint(36.9112, -1.2201), 4326)::extensions.geography where id = ${p1!}`;
    const [row] = await env.admin.sql<{ name: string }[]>`select name from public.places where id = ${p1!}`;
    const member = await signIn(env);
    const { plan } = await member.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    // Only the plan's winning pitch keeps a switched-off place.
    const [pitch] = await env.admin.sql<{ id: string }[]>`
      insert into public.pitches (plan_id, place_id, pitched_by, status) values (${plan.id}, ${p1!}, ${member.userId}, 'active') returning id`;
    await env.admin.sql`update public.plans set decided_pitch_id = ${pitch!.id} where id = ${plan.id}`;

    const byName = { q: row!.name.slice(-6) };
    const nearby = { near: { lat: -1.2201, lng: 36.9112 } as never, radiusM: 300 };
    expect((await member.client.call("searchPlaces", { query: byName })).places.map((p) => p.id)).toContain(p1);

    // The source switch hides the place and lists it as switched off.
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${p1!}`;
    await env.admin.sql`insert into private.source_switched_off_places (place_id) values (${p1!})`;

    expect((await member.client.call("searchPlaces", { query: byName })).places.map((p) => p.id)).not.toContain(p1);
    expect((await member.client.call("searchPlaces", { query: nearby })).places.map((p) => p.id)).not.toContain(p1);
    expect((await caller(env).client.call("searchPlaces", { query: byName })).places.map((p) => p.id)).not.toContain(p1);

    // The plan's own link still works for the member, and for nobody else.
    const { place } = await member.client.call("getPlace", { params: { placeId: p1! } });
    expect(place.id).toBe(p1);
    await expectApiError(caller(env).client.call("getPlace", { params: { placeId: p1! } }), 404);
    const stranger = await signIn(env);
    await expectApiError(stranger.client.call("getPlace", { params: { placeId: p1! } }), 404);
  });
});
